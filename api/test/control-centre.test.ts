// Phase 6 admin control centre: M6.1 Home action queue, M6.2 review workspace decisions, M6.8 system health and alerts
// (docs/ADMIN-CONTROL-CENTRE.md). Both engines.
import crypto from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hmac } from '../src/crypto.js';
import { runReviewSync } from '../src/jobs/review-sync.js';
import { runSystemHealth } from '../src/jobs/system-health.js';
import { syncJobCatalog } from '../src/worker.js';
import { setSetting } from '../src/modules/config/store.js';
import type { Mail } from '../src/mailer.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
async function person(ctx: Ctx, role: string, name = `Test ${role}`) {
  const id = (await ctx.db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password, totp_enabled) VALUES ($1,$2,$3,'x',false,true) RETURNING id`,
    [`${role}-${crypto.randomBytes(4).toString('hex')}@staff.test`, name, role])).rows[0]!.id;
  const token = crypto.randomBytes(24).toString('base64url');
  await ctx.db.query(`INSERT INTO staff_sessions (token_hash, user_id, stage, expires_at) VALUES ($1,$2,'full', now() + interval '1 hour')`, [hmac(ctx.cfg.hashSecret, `staff-session|${token}`), id]);
  const call = async (method: string, path: string, body?: unknown) => {
    const r = await ctx.app.request('/admin/api' + path, { method, headers: { 'content-type': 'application/json', 'x-admin-request': '1', cookie: `aip_admin=${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null) as any };
  };
  return { id, name, call };
}
const actor = { id: null, name: 'test' };
const q = (ctx: Ctx, sql: string, p: unknown[] = []) => ctx.db.query<any>(sql, p);
async function candidates(ctx: Ctx, n: number, extra = '') {
  for (let i = 0; i < n; i++) await q(ctx, `INSERT INTO im_candidates (url, title, state${extra ? ', possible_duplicates' : ''}) VALUES ($1, $2, 'new'${extra ? `, '${extra}'` : ''})`, [`https://news.example.org/${crypto.randomUUID()}`, `Possible incident ${i + 1}${extra ? ' (dup)' : ''}`]);
}
const taskIds = async (ctx: Ctx, queue: string) => (await q(ctx, `SELECT id::int AS id FROM rev_tasks WHERE queue = $1 AND state <> 'resolved' ORDER BY id`, [queue])).rows.map((r) => r.id as number);

describe('M6.2 review workspace decisions', () => {
  it('dismisses through the dataset’s own route, records the decision and resolves the task', async () => {
    const ctx = await setup();
    const analyst = await person(ctx, 'analyst');
    await candidates(ctx, 1);
    await runReviewSync(ctx.db);
    const [id] = await taskIds(ctx, 'incident_candidate');
    const list = await analyst.call('GET', '/review?queue=incident_candidate');
    expect(list.status).toBe(200);
    const item = list.body.items.find((t: any) => t.id === id);
    expect(item.actions.map((a: any) => a.decision)).toEqual(['reject']);
    expect(item.actions[0]).toMatchObject({ label: 'Dismiss', bulk: true });
    expect(list.body.workspace).toMatchObject({ can_act: true, batch_limit: 25 });
    // A reason is required.
    expect((await analyst.call('POST', '/review/decide', { ids: [id], decision: 'reject', reason: '' })).status).toBe(400);
    // Approve is not offered for an intake candidate (a person creates the case in the Incident Map).
    expect((await analyst.call('POST', '/review/decide', { ids: [id], decision: 'approve', reason: 'looks right' })).body.error).toBe('not_available');
    const r = await analyst.call('POST', '/review/decide', { ids: [id], decision: 'reject', reason: 'Not about an automated system' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: true, done: 1, synced: true });
    expect((await q(ctx, `SELECT state, decided_by FROM im_candidates`)).rows[0]).toMatchObject({ state: 'dismissed', decided_by: 'Test analyst' });
    const d = (await q(ctx, `SELECT decision, reason, actor_name, native_route, native_status, outcome FROM rev_decisions WHERE task_id = $1`, [id])).rows;
    expect(d).toEqual([{ decision: 'reject', reason: 'Not about an automated system', actor_name: 'Test analyst', native_route: '/incidents/candidates/decide', native_status: 200, outcome: 'done' }]);
    const actions = (await q(ctx, `SELECT action FROM admin_audit ORDER BY seq`)).rows.map((x) => x.action);
    expect(actions).toContain('dismissed 1 candidates of the AI Incident Map intake');   // the native route's own line
    expect(actions).toContain('decided review tasks from the review workspace: reject');
    expect((await q(ctx, `SELECT state FROM rev_tasks WHERE id = $1`, [id])).rows[0].state).toBe('resolved');
    expect((await analyst.call('GET', `/review/tasks/${id}/history`)).body.items[0]).toMatchObject({ decision: 'reject', outcome: 'done' });
    // The record of decisions is append-only.
    await expect(q(ctx, `UPDATE rev_decisions SET reason = 'x'`)).rejects.toThrow(/append-only/);
    await expect(q(ctx, `DELETE FROM rev_decisions`)).rejects.toThrow(/append-only/);
  });

  it('batches only low-risk dismissals, within the configured limit', async () => {
    const ctx = await setup();
    const analyst = await person(ctx, 'analyst');
    await candidates(ctx, 4);
    await candidates(ctx, 1, '[{"kind":"title","case_id":"IM-AAAAAA"}]');   // possible duplicate: high risk
    await runReviewSync(ctx.db);
    const all = await taskIds(ctx, 'incident_candidate');
    const high = (await q(ctx, `SELECT id::int AS id FROM rev_tasks WHERE queue = 'incident_candidate' AND risk = 'high'`)).rows[0].id;
    const low = all.filter((x) => x !== high);
    const risky = await analyst.call('POST', '/review/decide', { ids: [low[0], high], decision: 'reject', reason: 'Not relevant' });
    expect(risky.status).toBe(409);
    expect(risky.body).toMatchObject({ error: 'not_low_risk', tasks: [high] });
    await setSetting(ctx.db, 'publication.batch_max_low_risk', 3, actor);
    const big = await analyst.call('POST', '/review/decide', { ids: low, decision: 'reject', reason: 'Not relevant' });
    expect(big.status).toBe(400);
    expect(big.body).toMatchObject({ error: 'batch_too_large', limit: 3 });
    const ok = await analyst.call('POST', '/review/decide', { ids: low.slice(0, 3), decision: 'reject', reason: 'Not relevant' });
    expect(ok.body).toMatchObject({ ok: true, done: 3 });
    const rows = (await q(ctx, `SELECT DISTINCT batch_id FROM rev_decisions`)).rows;
    expect(rows).toHaveLength(1);
    expect(rows[0].batch_id).toBeTruthy();
    expect((await q(ctx, `SELECT count(*)::int AS n FROM im_candidates WHERE state = 'dismissed'`)).rows[0].n).toBe(3);
    // The high-risk one is decided alone.
    expect((await analyst.call('POST', '/review/decide', { ids: [high], decision: 'reject', reason: 'Duplicate of the existing case' })).body.done).toBe(1);
  });

  it('respects the native rules: area, module admin-only checks, a refusal is recorded', async () => {
    const ctx = await setup();
    const editor = await person(ctx, 'editor'), analyst = await person(ctx, 'analyst'), reviewer = await person(ctx, 'reviewer'), admin = await person(ctx, 'admin');
    await q(ctx, `INSERT INTO intel_source_suggestions (url, domain, reason) VALUES ('https://gov.example.org','gov.example.org','cited by 3 documents'), ('https://min.example.org','min.example.org','cited twice')`);
    await q(ctx, `INSERT INTO src_suggestions (url, url_key, domain, name, found_by) VALUES ('https://data.example.net/', 'data.example.net/', 'data.example.net', 'Sample portal', '{manual}')`).catch(() => null);
    await runReviewSync(ctx.db);
    const [s1, s2] = await taskIds(ctx, 'hub_source');
    // An analyst does not see Law & Standards tasks at all.
    expect((await analyst.call('POST', '/review/decide', { ids: [s1], decision: 'reject', reason: 'Not official' })).status).toBe(404);
    // The read-only reviewer holds no write capability.
    expect((await reviewer.call('POST', '/review/decide', { ids: [s1], decision: 'reject', reason: 'Not official' })).status).toBe(403);
    expect((await reviewer.call('GET', '/review')).body.items.every((t: any) => t.actions.length === 0)).toBe(true);
    // Decided in the native screen in the meantime: the forwarded call is refused and the refusal recorded.
    await q(ctx, `UPDATE intel_source_suggestions SET status = 'dismissed' WHERE domain = 'gov.example.org'`);
    const r = await editor.call('POST', '/review/decide', { ids: [s1], decision: 'reject', reason: 'Not official' });
    expect(r.body).toMatchObject({ ok: false, done: 0 });
    expect(r.body.results[0]).toMatchObject({ ok: false, status: 404 });
    expect((await q(ctx, `SELECT outcome, native_status FROM rev_decisions WHERE task_id = $1`, [s1])).rows[0]).toEqual({ outcome: 'refused', native_status: 404 });
    expect((await editor.call('POST', '/review/decide', { ids: [s2], decision: 'reject', reason: 'Not official' })).body.done).toBe(1);
    expect((await q(ctx, `SELECT status, decided_by FROM intel_source_suggestions WHERE domain = 'min.example.org'`)).rows[0]).toEqual({ status: 'dismissed', decided_by: 'Test editor' });
    // Suggested sources of the unified list: deciding is for administrators only (module rule), so editors are not offered it.
    const sug = await taskIds(ctx, 'source_suggestion');
    if (sug.length) {
      const e = (await editor.call('GET', '/review?queue=source_suggestion')).body.items[0];
      expect(e.actions).toEqual([]);
      expect((await editor.call('POST', '/review/decide', { ids: [sug[0]], decision: 'reject', reason: 'Not a source' })).body.error).toBe('not_available');
      expect((await admin.call('GET', '/review?queue=source_suggestion')).body.items[0].actions.map((a: any) => a.decision)).toEqual(['approve', 'reject']);
    }
  });

  it('assigns, defers and ages tasks; the mirror never overwrites them', async () => {
    const ctx = await setup();
    const analyst = await person(ctx, 'analyst'), editor = await person(ctx, 'editor'), admin = await person(ctx, 'admin');
    await candidates(ctx, 3);
    await runReviewSync(ctx.db);
    const [a, b, c] = await taskIds(ctx, 'incident_candidate');
    // Assigning needs the edit right of the task's area.
    const no = await admin.call('POST', '/review/assign', { ids: [a], staff_id: editor.id });
    expect(no.status).toBe(409);
    expect(no.body.error).toBe('not_allowed_for_assignee');
    expect((await admin.call('POST', '/review/assign', { ids: [a, b], staff_id: analyst.id })).body).toMatchObject({ ok: true, changed: 2, to: 'Test analyst' });
    expect((await admin.call('GET', '/review/staff')).body.items.map((x: any) => x.name)).toEqual(expect.arrayContaining(['Test analyst', 'Test editor']));
    const mine = await analyst.call('GET', '/review?workspace=mine');
    expect(mine.body.items.map((t: any) => t.id).sort()).toEqual([a, b].sort());
    expect(mine.body.items[0].ws_assignee_name).toBe('Test analyst');
    // SLA ageing: intake candidates are priority 7 (low band, default 60 days).
    await q(ctx, `UPDATE im_candidates SET fetched_at = now() - interval '70 days'`);
    await runReviewSync(ctx.db);
    expect((await q(ctx, `SELECT ws_assignee_name FROM rev_tasks WHERE id = $1`, [a])).rows[0].ws_assignee_name).toBe('Test analyst');   // kept by the sync
    let over = await analyst.call('GET', '/review?workspace=overdue');
    expect(over.body.items.map((t: any) => t.id).sort()).toEqual([a, b, c].sort());
    expect(over.body.items[0]).toMatchObject({ overdue: true });
    await setSetting(ctx.db, 'review.sla_days_low', 90, actor);
    expect((await analyst.call('GET', '/review?workspace=overdue')).body.total).toBe(0);
    await setSetting(ctx.db, 'review.sla_days_low', 30, actor);
    // Deferral: date and reason required, at most three months; a deferred task is not overdue.
    const soon = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
    expect((await analyst.call('POST', '/review/defer', { ids: [c], until: soon })).body.error).toBe('reason_required');
    expect((await analyst.call('POST', '/review/defer', { ids: [c], until: '2099-01-01', reason: 'later' })).body.error).toBe('invalid_date');
    expect((await analyst.call('POST', '/review/defer', { ids: [c], until: soon, reason: 'Waiting for the regulator’s statement' })).body.changed).toBe(1);
    over = await analyst.call('GET', '/review?workspace=overdue');
    expect(over.body.items.map((t: any) => t.id).sort()).toEqual([a, b].sort());
    expect((await analyst.call('GET', '/review?workspace=deferred')).body.items[0]).toMatchObject({ id: c, deferred: true, defer_reason: 'Waiting for the regulator’s statement' });
    expect((await analyst.call('POST', '/review/defer', { ids: [c], until: null })).body.changed).toBe(1);
    expect((await analyst.call('POST', '/review/assign', { ids: [a], staff_id: null })).body.to).toBeNull();
    const kinds = (await q(ctx, `SELECT decision FROM rev_decisions ORDER BY id`)).rows.map((r) => r.decision);
    expect(kinds).toEqual(['assign', 'assign', 'defer', 'undefer', 'unassign']);
  });
});

describe('M6.1 Home action queue', () => {
  it('one prioritised list from real tables, filtered by the viewer’s capabilities', async () => {
    const ctx = await setup();
    const admin = await person(ctx, 'admin'), editor = await person(ctx, 'editor'), advisor = await person(ctx, 'advisor'), reviewer = await person(ctx, 'reviewer');
    await candidates(ctx, 2);
    await q(ctx, `INSERT INTO intel_source_suggestions (url, domain, reason) VALUES ('https://gov.example.org','gov.example.org','cited')`);
    await runReviewSync(ctx.db);
    await q(ctx, `INSERT INTO job_runs (job, started_at, finished_at, ok, error) VALUES ('sources-sync', now() - interval '1 hour', now() - interval '1 hour', false, 'connection refused')`);
    await q(ctx, `INSERT INTO staff_users (email, name, role, password_hash, locked_until) VALUES ('locked@staff.test', 'Locked person', 'editor', 'x', now() + interval '10 minutes')`);
    await q(ctx, `UPDATE src_sources SET enabled = true, consecutive_failures = 3, last_error = 'HTTP 503' WHERE id = (SELECT id FROM src_sources WHERE access IN ('public','free_registration') ORDER BY id LIMIT 1)`);
    const failing = (await q(ctx, `SELECT count(*)::int AS n FROM src_sources WHERE enabled AND (consecutive_failures > 0 OR last_error IS NOT NULL OR last_status IN ('error','failed'))`)).rows[0].n;

    const a = (await admin.call('GET', '/dashboard/actions')).body;
    const ids = a.items.map((i: any) => i.id);
    expect(ids).toEqual(expect.arrayContaining(['review:incident_candidate', 'review:hub_source', 'job:worker:sources-sync', 'staff:locked', 'audit:not_verified']));
    const cand = a.items.find((i: any) => i.id === 'review:incident_candidate');
    expect(cand).toMatchObject({ category: 'review', count: 2, link: '#/review?queue=incident_candidate' });
    expect(a.items.find((i: any) => i.id === 'review:hub_source')).toMatchObject({ category: 'source_suggestions', count: 1 });
    if (failing) expect(a.items.find((i: any) => i.id === 'sources:failing')).toMatchObject({ count: failing, link: '#/sources?health=failing' });
    // Sorted by priority.
    const pr = a.items.map((i: any) => i.priority);
    expect([...pr].sort((x: number, y: number) => x - y)).toEqual(pr);

    // The editor: Law & Standards suggestions, but no Incident Map tasks, no security alerts about accounts, no other areas' jobs.
    const e = (await editor.call('GET', '/dashboard/actions')).body.items.map((i: any) => i.id);
    expect(e).toContain('review:hub_source');
    expect(e).not.toContain('review:incident_candidate');
    expect(e).not.toContain('staff:locked');
    expect(e).not.toContain('audit:not_verified');
    // The advisor: nothing of the Hub, the Incident Map, jobs or security.
    const v = (await advisor.call('GET', '/dashboard/actions')).body.items.map((i: any) => i.id);
    expect(v.filter((x: string) => /^(review:(hub|incident)|job:|staff:|audit:|sources:)/.test(x))).toEqual([]);
    // The read-only reviewer reads the list too (dashboard:view) but only its own areas.
    const rv = (await reviewer.call('GET', '/dashboard/actions'));
    expect(rv.status).toBe(200);
    expect(rv.body.items.map((i: any) => i.id)).not.toContain('staff:locked');
  });
});

describe('M6.8 system health', () => {
  it('reads database, worker, queue, jobs, storage, breaker, chain, AI and backups from real tables', async () => {
    const ctx = await setup();
    const admin = await person(ctx, 'admin'), editor = await person(ctx, 'editor');
    expect((await editor.call('GET', '/system-health')).status).toBe(403);
    let h = (await admin.call('GET', '/system-health')).body;
    expect(h.database.ok).toBe(true);
    expect(h.worker.status).toBe('never');
    expect(h.queue).toMatchObject({ queued: 0, dead_letter: 0, lag_s: null });
    expect(h.audit.verified).toBe(false);
    expect(h.ai.paused).toBe(true);
    expect(h.backups.status).toBe('not_known');
    expect(h.email.configured).toBe(false);
    expect(h.checks.map((c: any) => c.key)).toContain('audit:not_verified');

    await q(ctx, `INSERT INTO job_runs (job, started_at, finished_at, ok) VALUES ('review-sync', now() - interval '1 minute', now(), true)`);
    await q(ctx, `INSERT INTO intel_jobs (type, status, run_after) VALUES ('coverage', 'queued', now() - interval '45 minutes')`);
    await q(ctx, `INSERT INTO intel_jobs (type, status, dead_at, error) VALUES ('coverage', 'failed', now(), 'boom')`);
    await q(ctx, `INSERT INTO im_runs (period, trigger, status, requested_by, started_at, finished_at, error) VALUES ('2026-11', 'manual', 'failed', 'Test admin', now() - interval '1 hour', now() - interval '1 hour', 'network: 5 of 6 hosts could not be reached')`);
    h = (await admin.call('GET', '/system-health')).body;
    expect(h.worker.status).toBe('running');
    expect(h.queue).toMatchObject({ queued: 1, ready: 1, dead_letter: 1 });
    expect(h.queue.lag_s).toBeGreaterThan(40 * 60);
    expect(h.jobs.find((j: any) => j.kind === 'worker' && j.name === 'review-sync')).toMatchObject({ last_status: 'succeeded' });
    expect(h.jobs.find((j: any) => j.kind === 'worker' && j.name === 'review-sync').last_success_at).toBeTruthy();
    expect(h.network.runs.find((r: any) => r.table === 'im_runs')).toMatchObject({ tripped_last_run: true, trips_30d: 1 });
    expect(h.checks.map((c: any) => c.key)).toEqual(expect.arrayContaining(['queue:lag', 'queue:dead_letter', 'network:im_runs']));
    expect(typeof h.storage.raw_files).toBe('number');
  });

  it('opens alerts once, e-mails them as configured, closes them when the check passes', async () => {
    const ctx = await setup();
    await q(ctx, `INSERT INTO staff_users (email, name, role, password_hash, totp_enabled) VALUES ('boss@staff.test', 'Boss', 'admin', 'x', true), ('ed@staff.test', 'Ed', 'editor', 'x', true)`);
    await q(ctx, `INSERT INTO job_runs (job, started_at, finished_at, ok, error) VALUES ('sources-sync', now() - interval '1 hour', now() - interval '1 hour', false, 'connection refused')`);
    await syncJobCatalog(ctx.db, true);   // the worker writes the catalogue when it starts
    const sent: Mail[] = [];
    const mail = async (m: Mail) => { sent.push(m); };
    let r = await runSystemHealth(ctx.db, ctx.cfg, mail);
    expect(r.opened).toBeGreaterThan(0);
    expect(sent).toHaveLength(0);   // both notification settings are off by default
    expect((await q(ctx, `SELECT key FROM sys_alerts WHERE resolved_at IS NULL ORDER BY key`)).rows.map((x) => x.key)).toEqual(expect.arrayContaining(['audit:not_verified', 'job:worker:sources-sync']));
    await setSetting(ctx.db, 'notifications.failed_job_alerts', true, actor);
    await setSetting(ctx.db, 'notifications.security_alert_recipients', ['security@example.org'], actor);
    r = await runSystemHealth(ctx.db, ctx.cfg, mail);
    expect(r.opened).toBe(0);
    expect(sent.map((m) => m.to).sort()).toEqual(['boss@staff.test', 'security@example.org']);
    const jobMail = sent.find((m) => m.to === 'boss@staff.test')!;
    expect(jobMail.text).toContain('Job failed');
    expect(jobMail.text).not.toContain('connection refused');   // the problem only, not its details
    expect(sent.find((m) => m.to === 'security@example.org')!.text).toContain('activity-log chain');
    // Nothing new: no further e-mail.
    await runSystemHealth(ctx.db, ctx.cfg, mail);
    expect(sent).toHaveLength(2);
    // The job succeeds again: the alert closes.
    await q(ctx, `INSERT INTO job_runs (job, started_at, finished_at, ok) VALUES ('sources-sync', now(), now(), true)`);
    r = await runSystemHealth(ctx.db, ctx.cfg, mail);
    expect(r.closed).toBeGreaterThanOrEqual(1);
    expect((await q(ctx, `SELECT resolved_at FROM sys_alerts WHERE key = 'job:worker:sources-sync'`)).rows[0].resolved_at).not.toBeNull();
  });
});
