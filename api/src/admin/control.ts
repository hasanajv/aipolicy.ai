// Admin control centre (Phase 6; docs/ADMIN-CONTROL-CENTRE.md):
//
//   GET  /dashboard/actions   M6.1 Home: ONE prioritised list of what needs a person now — review tasks by queue (with
//                             SLA ageing), change suggestions, suggested sources, failed jobs and the dead letter, failing
//                             sources, items whose review or deadline falls in the next 14 days, unread reporter messages,
//                             open enquiries, security alerts. Each entry links to the screen where it is dealt with. Every
//                             entry is filtered by the viewer's capabilities (permissions.ts); nothing is counted for an
//                             area the person cannot open.
//   GET  /system-health       M6.8 System health (area "health", administrators): database, worker, queue, jobs, storage,
//                             network circuit breaker, activity-log chain, backups (not known), AI (paused), e-mail, alerts.
//   POST /system-health/check run the health checks and the alert e-mails now (the job system-health does it every 15 min).
//
// Every figure comes from a real table at the time of asking (no samples, no estimates).
import { Hono, type Context } from 'hono';
import type { Deps } from '../app.js';
import { audit, areasFor, type AdminEnv } from './auth.js';
import { can, type Capability } from './permissions.js';
import { jobsAttention } from './jobs.js';
import { syncJobCatalog } from '../worker.js';
import { queueSummary } from '../modules/review/store.js';
import { securityChecks, healthReport } from '../modules/health/report.js';
import { OBSERVATORY_DEFS } from '../modules/datasets/index.js';
import { runSystemHealth } from '../jobs/system-health.js';
import { viewerOf } from './review.js';

export interface ActionItem {
  id: string; category: string; category_label: string; priority: number; title: string; detail: string | null; count: number | null; link: string; since: string | null;
}
const CATEGORY: Record<string, string> = {
  security: 'Security', review: 'Review', changes: 'Change suggestions', source_suggestions: 'Suggested sources', jobs: 'Failed jobs', sources: 'Failing sources',
  expiring: 'Due soon', messages: 'Messages', enquiries: 'Enquiries',
};
const QUEUE_CATEGORY: Record<string, string> = { source_change: 'changes', source_suggestion: 'source_suggestions', hub_source: 'source_suggestions' };
/** Look-ahead for "due soon" (review dates, engagement deadlines). */
export const DUE_SOON_DAYS = 14;
const ADVISORY_INTEREST = `coalesce(interest, '') ILIKE '%advisory%'`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());

export async function actionQueue(deps: Deps, c: Context<AdminEnv>): Promise<{ items: ActionItem[]; generated_at: string; review_last_sync: string | null; due_soon_days: number }> {
  const { db } = deps;
  const s = c.get('staff');
  const has = (cap: string) => can(s.accountRole, cap as Capability);
  const items: ActionItem[] = [];
  const push = (x: Omit<ActionItem, 'category_label'>) => items.push({ ...x, category_label: CATEGORY[x.category] ?? x.category });

  // Security alerts (each check names the capability needed to see it).
  for (const ch of await securityChecks(db, deps.cfg)) {
    if (!has(ch.capability)) continue;
    push({ id: ch.key, category: 'security', priority: ch.severity === 'critical' ? 1 : 3, title: ch.title, detail: ch.detail, count: null, link: ch.link, since: null });
  }

  // Review tasks, per queue (already limited to the person's areas; admin-only tasks to administrators).
  if (has('dashboard:view')) {
    const v = await viewerOf(c, db);
    for (const q of await queueSummary(db, v)) {
      const parts = [q.high ? `${q.high} high risk` : null, q.overdue ? `${q.overdue} past the review time` : null, q.mine ? `${q.mine} assigned to you` : null,
        q.deferred ? `${q.deferred} deferred` : null, q.items !== q.tasks ? `${q.items} items` : null].filter(Boolean);
      push({ id: `review:${q.queue}`, category: QUEUE_CATEGORY[q.queue] ?? 'review', priority: Math.max(1, q.top_priority - (q.overdue ? 1 : 0)), title: q.label,
        detail: parts.join(' · ') || null, count: q.tasks, link: `#/review?queue=${encodeURIComponent(q.queue)}`, since: q.oldest });
    }
  }

  // Failed jobs and the dead letter (jobs of the person's areas).
  if (has('jobs:view')) {
    const att = await jobsAttention(db, areasFor(s.accountRole) as string[]);
    for (const j of att.jobs) push({ id: `job:${j.kind}:${j.name}`, category: 'jobs', priority: /failed|stopped/i.test(j.reason) ? 2 : 4, title: j.label, detail: j.reason, count: null,
      link: `#/jobs/${j.kind}/${encodeURIComponent(j.name)}`, since: null });
    if (att.dead_letter > 0 && !att.jobs.length) push({ id: 'jobs:dead_letter', category: 'jobs', priority: 3, title: 'Jobs in the dead letter', detail: 'Retry or discard each with a note.', count: att.dead_letter, link: '#/jobs', since: null });
  }

  // Failing sources (same rule as the source registry's "Failing" filter).
  if (has('sources:view')) {
    const rows = (await db.query<{ name: string; since: unknown }>(`SELECT name, last_attempt_at AS since FROM src_sources
      WHERE enabled AND (consecutive_failures > 0 OR last_error IS NOT NULL OR last_status IN ('error','failed')) ORDER BY consecutive_failures DESC, name`)).rows;
    if (rows.length) push({ id: 'sources:failing', category: 'sources', priority: 4, title: plural(rows.length, 'source') + ' failing', detail: rows.slice(0, 4).map((r) => r.name).join(', ') + (rows.length > 4 ? ', …' : ''),
      count: rows.length, link: '#/sources?health=failing', since: null });
  }

  // Due soon: periodic reviews of published records, engagement deadlines (counts only).
  if (has('incidents:view')) {
    const r = (await db.query<{ n: number; first: unknown }>(`SELECT count(*)::int AS n, min(next_review_at) AS first FROM im_cases
      WHERE state = 'published' AND NOT coalesce(review_overdue, false) AND next_review_at <= now() + interval '${DUE_SOON_DAYS} days'`)).rows[0]!;
    if (r.n) push({ id: 'expiring:incident_reviews', category: 'expiring', priority: 6, title: 'Incident Map cases due for their periodic review', detail: `In the next ${DUE_SOON_DAYS} days; first ${iso(r.first)?.slice(0, 10)}.`,
      count: r.n, link: '#/incident-map/cases', since: null });
  }
  for (const d of OBSERVATORY_DEFS) {
    if (!has(`${d.area}:view`)) continue;
    const r = (await db.query<{ n: number; first: unknown }>(`SELECT count(*)::int AS n, min(next_review_at) AS first FROM obs_records WHERE dataset = $1 AND state = 'published' AND next_review_at <= current_date + ${DUE_SOON_DAYS}`, [d.dataset])).rows[0]!;
    if (r.n) push({ id: `expiring:${d.dataset}`, category: 'expiring', priority: 6, title: `${d.label}: published records due for review`, detail: `Review date in the next ${DUE_SOON_DAYS} days or passed; first ${iso(r.first)?.slice(0, 10)}.`,
      count: r.n, link: `#/observatory/${d.slug}`, since: null });
  }
  if (has('advisory:view')) {
    const r = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM engagements WHERE stage IN ('engagement','delivery','report') AND due_on < current_date + ${DUE_SOON_DAYS}`)).rows[0]!;
    if (r.n) push({ id: 'expiring:engagements', category: 'expiring', priority: 4, title: `Advisory engagements due in the next ${DUE_SOON_DAYS} days or overdue`, detail: null, count: r.n, link: '#/engagements', since: null });
  }

  // Bias Registry: reporters waiting for a reply (a count only).
  if (has('reports:view')) {
    const n = (await db.query<{ n: number }>(`SELECT count(DISTINCT report_id)::int AS n FROM report_messages WHERE direction = 'inbound' AND read_at IS NULL`)).rows[0]!.n;
    if (n) push({ id: 'messages:reporters', category: 'messages', priority: 2, title: 'Reporters waiting for a reply', detail: null, count: n, link: '#/inbox', since: null });
    const mine = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM reports WHERE assignee_id = $1 AND status NOT IN ('published','merged','rejected')`, [s.id])).rows[0]!.n;
    if (mine) push({ id: 'reports:mine', category: 'review', priority: 3, title: 'Open Bias Registry reports assigned to you', detail: null, count: mine, link: '#/reports?view=mine', since: null });
  }
  if (has('enquiries:view')) {
    const scope = s.role === 'admin' ? 'true' : s.role === 'advisor' ? ADVISORY_INTEREST : `NOT ${ADVISORY_INTEREST}`;
    const r = (await db.query<{ n: number; first: unknown }>(`SELECT count(*)::int AS n, min(created_at) AS first FROM contact_enquiries WHERE handled_at IS NULL AND ${scope}`)).rows[0]!;
    if (r.n) push({ id: 'enquiries:open', category: 'enquiries', priority: 5, title: 'Messages from the contact form', detail: null, count: r.n, link: '#/enquiries', since: iso(r.first) });
  }

  items.sort((a, b) => a.priority - b.priority || (b.count ?? 0) - (a.count ?? 0) || a.title.localeCompare(b.title));
  const last = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'review.last_sync'`)).rows[0]?.value ?? null;
  return { items, generated_at: new Date().toISOString(), review_last_sync: last?.at ?? null, due_soon_days: DUE_SOON_DAYS };
}

export function healthAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  app.get('/', async (c) => {
    await syncJobCatalog(db);   // the catalogue of jobs the report lists (written from the code)
    return c.json({ ...(await healthReport(db, deps.cfg)), can_check: can(c.get('staff').accountRole, 'health:edit') });
  });
  app.post('/check', async (c) => {
    await syncJobCatalog(db);
    const r = await runSystemHealth(db, deps.cfg, deps.mail);
    await audit(deps, c.get('staff'), 'ran the system health checks', null, r);
    return c.json({ ok: true, ...r });
  });
  return app;
}
