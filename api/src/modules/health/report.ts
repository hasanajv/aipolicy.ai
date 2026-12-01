// M6.8 — system health (brief §14.10; docs/ADMIN-CONTROL-CENTRE.md §3). Every figure is read from the real tables (or
// the storage folder) at the moment of asking; where the platform does not record something (backups without BACKUP_STATUS_FILE), the report says
// "not known" instead of guessing. Also the checks behind the Home security alerts (M6.1) and the alert e-mails
// (job "system-health", migration 101): each check names the capability a person needs to see it.
import fs from 'node:fs';
import { firstReleaseGates } from '../verification/release-gate.js';
import type { Db } from '../../db.js';
import type { Config } from '../../config.js';
import { readAiControl, aiSpentToday, aiSpentThisMonth } from '../../ai/control.js';
import { budgetAlerts } from '../../ai/budget.js';
import { NETWORK_BREAKER_SHARE, NETWORK_BREAKER_MIN_HOSTS } from '../../net-health.js';
import { storageRoot } from '../../core/storage.js';
import { diskUsage } from '../documents/store.js';
import { secretStatus } from '../config/store.js';
import { backupChecks, backupHealth } from './backup-status.js';
import { targetChecks, targetStatus } from '../targets/status.js';
import { migrationStatus } from '../../migrate.js';

const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
const ageS = (d: unknown) => (d == null ? null : Math.max(0, Math.round((Date.now() - new Date(d as string).getTime()) / 1000)));

/** The worker runs jobs due every minute; with no tick for this long it is treated as stopped. */
export const WORKER_STALE_MINUTES = 5;
/** The activity-log chain is verified daily (job audit-anchor at 01:50 UTC); older than this is "not verified recently". */
export const AUDIT_VERIFY_MAX_HOURS = 48;
/** Queue jobs ready to run for longer than this mean the queue is not being worked. */
export const QUEUE_LAG_WARN_MINUTES = 30;

export type Severity = 'critical' | 'warning';
export interface Check { key: string; category: 'jobs' | 'security' | 'platform' | 'budget'; severity: Severity; title: string; detail: string | null; link: string; capability: string }

async function one<T = any>(db: Db, sql: string, p: unknown[] = []): Promise<T> { return (await db.query<any>(sql, p)).rows[0] as T; }

export async function databaseHealth(db: Db) {
  const t0 = Date.now();
  try {
    await db.query('SELECT 1');
    const latency_ms = Date.now() - t0;
    const version = (await one<{ v: string }>(db, `SELECT current_setting('server_version') AS v`)).v;
    let size_bytes: number | null = null;
    try { size_bytes = Number((await one<{ n: string }>(db, `SELECT pg_database_size(current_database())::text AS n`)).n); } catch { /* not offered by this engine */ }
    return { ok: true, latency_ms, version, size_bytes };
  } catch (e) { return { ok: false, latency_ms: null, version: null, size_bytes: null, error: (e as Error).message.slice(0, 200) }; }
}

export async function workerHealth(db: Db) {
  const r = await one(db, `SELECT max(started_at) AS last_tick, max(finished_at) AS last_finish FROM job_runs`);
  const running = (await db.query<{ job: string; locked_until: unknown }>(`SELECT job, locked_until FROM job_locks WHERE locked_until > now() ORDER BY job`)).rows;
  const age = ageS(r.last_tick);
  return { last_tick_at: iso(r.last_tick), last_finish_at: iso(r.last_finish), age_s: age,
    status: age == null ? 'never' : age > WORKER_STALE_MINUTES * 60 ? 'stale' : 'running', stale_after_minutes: WORKER_STALE_MINUTES,
    running_now: running.map((x) => ({ job: x.job, until: iso(x.locked_until) })) };
}

export async function queueHealth(db: Db) {
  const t = await one(db, `SELECT count(*) FILTER (WHERE status = 'queued')::int AS queued, count(*) FILTER (WHERE status = 'queued' AND run_after <= now())::int AS ready,
      min(run_after) FILTER (WHERE status = 'queued' AND run_after <= now()) AS oldest_ready, count(*) FILTER (WHERE status = 'running')::int AS running,
      count(*) FILTER (WHERE status = 'running' AND locked_until < now())::int AS expired_leases, count(*) FILTER (WHERE status = 'paused')::int AS paused
    FROM intel_jobs WHERE status IN ('queued','running','paused')`);
  const dead = (await one<{ n: number }>(db, `SELECT count(*)::int AS n FROM dead_letter`)).n;
  const byQueue = (await db.query<any>(`SELECT queue, count(*) FILTER (WHERE status = 'queued')::int AS queued, count(*) FILTER (WHERE status = 'queued' AND run_after <= now())::int AS ready,
      count(*) FILTER (WHERE status = 'running')::int AS running, min(run_after) FILTER (WHERE status = 'queued' AND run_after <= now()) AS oldest_ready
    FROM intel_jobs WHERE status IN ('queued','running') GROUP BY queue ORDER BY queue`)).rows;
  const deadByQueue = new Map((await db.query<any>(`SELECT queue, count(*)::int AS n FROM dead_letter GROUP BY queue`)).rows.map((r) => [r.queue, r.n]));
  return { queued: t.queued, ready: t.ready, running: t.running, paused: t.paused, expired_leases: t.expired_leases, dead_letter: dead,
    oldest_ready_at: iso(t.oldest_ready), lag_s: ageS(t.oldest_ready), lag_warn_minutes: QUEUE_LAG_WARN_MINUTES,
    by_queue: [...new Set([...byQueue.map((q) => q.queue), ...deadByQueue.keys()])].sort().map((q) => {
      const r = byQueue.find((x) => x.queue === q);
      return { queue: q, queued: r?.queued ?? 0, ready: r?.ready ?? 0, running: r?.running ?? 0, lag_s: ageS(r?.oldest_ready), dead_letter: deadByQueue.get(q) ?? 0 };
    }) };
}

/** Last run and last successful run of every job in the automation catalogue (automation_jobs, written by the code). */
export async function jobsHealth(db: Db) {
  const cat = (await db.query<any>(`SELECT kind, name, label, area, dataset, schedule FROM automation_jobs ORDER BY kind, name`)).rows;
  const agg = new Map((await db.query<any>(`SELECT job_kind, job, max(at) FILTER (WHERE status = 'succeeded') AS last_success, count(*) FILTER (WHERE status IN ('failed','interrupted','dead') AND at > now() - interval '7 days')::int AS failed_7d
    FROM automation_runs GROUP BY 1, 2`)).rows.map((r) => [`${r.job_kind}:${r.job}`, r]));
  const last = new Map((await db.query<any>(`SELECT DISTINCT ON (job_kind, job) job_kind, job, status, at, error FROM automation_runs ORDER BY job_kind, job, at DESC NULLS LAST`)).rows.map((r) => [`${r.job_kind}:${r.job}`, r]));
  return cat.map((e) => {
    const a = agg.get(`${e.kind}:${e.name}`), l = last.get(`${e.kind}:${e.name}`);
    return { kind: e.kind, name: e.name, label: e.label, area: e.area, dataset: e.dataset, schedule: e.schedule,
      last_run_at: iso(l?.at), last_status: l?.status ?? 'never', last_error: l?.error ? String(l.error).slice(0, 300) : null,
      last_success_at: iso(a?.last_success), failed_7d: a?.failed_7d ?? 0 };
  });
}

/** The run-level network circuit breaker (net-health.ts): whether the latest run of each link-checking job tripped it. */
export async function networkHealth(db: Db) {
  const rows = (await db.query<any>(`SELECT DISTINCT ON (source_table) source_table, job, status, at, error FROM automation_runs
    WHERE source_table IN ('algo_runs','im_runs','intel_verification_runs') ORDER BY source_table, at DESC NULLS LAST`)).rows;
  const trips = new Map((await db.query<any>(`SELECT source_table, max(at) AS at, count(*) FILTER (WHERE at > now() - interval '30 days')::int AS n30 FROM automation_runs
    WHERE source_table IN ('algo_runs','im_runs','intel_verification_runs') AND error LIKE 'network:%' GROUP BY 1`)).rows.map((r) => [r.source_table, r]));
  const LABEL: Record<string, string> = { algo_runs: 'Algorithm Register refresh', im_runs: 'Incident Map check (links)', intel_verification_runs: 'Law & Standards verification' };
  return { share: NETWORK_BREAKER_SHARE, min_hosts: NETWORK_BREAKER_MIN_HOSTS,
    rule: `A run that cannot reach more than ${Math.round(NETWORK_BREAKER_SHARE * 100)} % of at least ${NETWORK_BREAKER_MIN_HOSTS} distinct hosts is treated as a network outage: it writes nothing about links and keeps the previous statuses.`,
    runs: Object.keys(LABEL).map((t) => {
      const r = rows.find((x) => x.source_table === t), tr = trips.get(t);
      return { table: t, label: LABEL[t], last_run_at: iso(r?.at), last_status: r?.status ?? 'never', tripped_last_run: !!r?.error && String(r.error).startsWith('network:'),
        last_trip_at: iso(tr?.at), trips_30d: tr?.n30 ?? 0, error: r?.error && String(r.error).startsWith('network:') ? String(r.error).slice(0, 300) : null };
    }) };
}

export async function storageHealth(db: Db) {
  const raw = await one(db, `SELECT count(*)::int AS files, coalesce(sum(bytes), 0)::bigint::text AS bytes FROM doc_raw_files`);
  let disk: { dir: string; files: number; bytes: number; complete: boolean }[] = [];
  let root: string | null = null;
  try { root = storageRoot(); disk = fs.existsSync(root) ? diskUsage(root) : []; } catch { /* storage not reachable */ }
  const db_ = await databaseHealth(db);
  return { database_bytes: db_.size_bytes, raw_files: raw.files, raw_bytes: Number(raw.bytes), root_configured: !!process.env.HUB_STORAGE_DIR,
    folders: disk, folders_bytes: disk.reduce((a, x) => a + x.bytes, 0), folders_complete: disk.every((x) => x.complete) };
}

export async function auditHealth(db: Db) {
  const r = (await db.query<{ value: any; updated_by: string | null; updated_at: unknown }>(`SELECT value, updated_by, updated_at FROM settings WHERE key = 'audit.chain.verification'`)).rows[0];
  const entries = (await one<{ n: number }>(db, `SELECT count(*)::int AS n FROM admin_audit`)).n;
  if (!r) return { verified: false, ok: null, entries, checked_at: null, by: null, age_h: null, first_break: null, max_age_h: AUDIT_VERIFY_MAX_HOURS };
  const at = r.value?.checkedAt ?? iso(r.updated_at);
  const age = ageS(at);
  return { verified: true, ok: !!r.value?.ok, entries, entries_checked: r.value?.count ?? null, checked_at: at, by: r.updated_by, age_h: age == null ? null : Math.round(age / 360) / 10,
    first_break: r.value?.firstBreak ?? null, anchors_checked: r.value?.anchorsChecked ?? null, max_age_h: AUDIT_VERIFY_MAX_HOURS };
}

export async function aiHealth(db: Db, cfg: Config) {
  const c = await readAiControl(db, !!cfg.ai?.startPaused, true);
  let today = 0, month = 0;
  try { today = await aiSpentToday(db); month = await aiSpentThisMonth(db); } catch { /* no ai_runs */ }
  return { paused: c.paused, daily_ceiling_usd: c.dailyUsd, monthly_ceiling_usd: c.monthlyUsd, spent_today_usd: Math.round(today * 100) / 100, spent_month_usd: Math.round(month * 100) / 100,
    note: c.paused ? 'AI is paused (owner decision): nothing calls an AI provider; every public feature works without it. Switching it on is the owner’s decision (Settings → AI & automation).' : 'AI is switched on (Settings → AI & automation).' };
}

/** Security checks (Home alerts, health page, alert e-mails). */
export async function securityChecks(db: Db, cfg: Config): Promise<Check[]> {
  const out: Check[] = [];
  const a = await auditHealth(db);
  if (a.verified && a.ok === false) out.push({ key: 'audit:chain_broken', category: 'security', severity: 'critical', title: 'The activity-log chain is broken',
    detail: `First break at entry ${a.first_break?.seq ?? '?'}${a.first_break?.reason ? ` (${a.first_break.reason})` : ''}; checked ${a.checked_at}.`, link: '#/activity', capability: 'activity:view' });
  else if (!a.verified || (a.age_h ?? 0) > AUDIT_VERIFY_MAX_HOURS) out.push({ key: 'audit:not_verified', category: 'security', severity: 'warning',
    title: a.verified ? 'The activity-log chain has not been verified recently' : 'The activity-log chain has never been verified',
    detail: a.verified ? `Last verified ${a.checked_at} (more than ${AUDIT_VERIFY_MAX_HOURS} hours ago). The daily job audit-anchor verifies it.` : 'The daily job audit-anchor verifies it; "Verify the chain now" on the Activity page does it at once.', link: '#/activity', capability: 'activity:view' });
  const locked = (await db.query<{ name: string }>(`SELECT name FROM staff_users WHERE active AND locked_until > now() ORDER BY name`)).rows;
  if (locked.length) out.push({ key: 'staff:locked', category: 'security', severity: 'warning', title: `${locked.length} staff account${locked.length === 1 ? ' is' : 's are'} locked after failed sign-ins`,
    detail: locked.map((x) => x.name).slice(0, 5).join(', '), link: '#/team', capability: 'team:view' });
  const failed = (await one<{ n: number }>(db, `SELECT count(*)::int AS n FROM admin_audit WHERE action LIKE 'failed sign-in%' AND at > now() - interval '24 hours'`)).n;
  if (failed > 0) out.push({ key: 'staff:failed_signins', category: 'security', severity: 'warning', title: `${failed} failed staff sign-in${failed === 1 ? '' : 's'} in the last 24 hours`,
    detail: 'Wrong passwords, wrong codes, locked or unknown accounts (Activity log).', link: '#/activity', capability: 'activity:view' });
  if (cfg.staffTwoStepRequired) {
    const no2 = (await db.query<{ name: string }>(`SELECT name FROM staff_users WHERE active AND NOT totp_enabled ORDER BY name`)).rows;
    if (no2.length) out.push({ key: 'staff:no_two_step', category: 'security', severity: 'warning', title: `${no2.length} active staff account${no2.length === 1 ? ' has' : 's have'} not enrolled two-step sign-in`,
      detail: `${no2.map((x) => x.name).slice(0, 5).join(', ')} — they can only reach their account page until they enrol.`, link: '#/team', capability: 'team:view' });
  }
  try {
    const s = await secretStatus(db, cfg);
    const rot = s.items.filter((x) => x.needsRotation);
    if (rot.length) out.push({ key: 'secrets:rotation', category: 'security', severity: 'warning', title: `${rot.length} stored secret${rot.length === 1 ? ' is' : 's are'} encrypted with an older key version`,
      detail: rot.map((x) => x.label).join(', ') + ' — re-encrypt in Settings → Configuration.', link: '#/config', capability: 'config:view' });
    if (!s.keyConfigured && s.items.some((x) => x.stored)) out.push({ key: 'secrets:no_key', category: 'security', severity: 'critical', title: 'Stored secrets exist but CONFIG_SECRETS_KEY is not set',
      detail: 'They cannot be read until the key is configured on the server.', link: '#/config', capability: 'config:view' });
  } catch { /* configuration centre not available */ }
  return out;
}

/** Platform and job checks for the health page and the alert e-mails. */
export async function platformChecks(db: Db): Promise<Check[]> {
  const out: Check[] = [];
  // First-release verification (lead decision of 1 Dec 2026): a collection rule whose first-pass precision is below the
  // target's minimum needs a rule review; a campaign with fewer than 20 decided verdicts released only re-checked items.
  for (const g of await firstReleaseGates(db).catch(() => [])) {
    if (g.rule_review_needed) out.push({ key: `verification:rule_review:${g.target_id}`, category: 'platform', severity: 'warning',
      title: `Rule review needed: ${g.target_id} (first-pass precision ${((g.first_pass.precision ?? 0) * 100).toFixed(1)} %, minimum ${((g.min_precision ?? 0) * 100).toFixed(0)} %)`,
      detail: `Independent check #${g.campaign_id}: ${g.first_pass.confirmed} of ${g.first_pass.decided} collected values confirmed at the first pass (after corrections and re-check: ${g.final.confirmed} of ${g.final.decided}). The collection rules of this tracker should be reviewed before the next monthly update.`,
      link: '#/system-health', capability: 'health:view' });
    if (g.small_sample) out.push({ key: `verification:small_sample:${g.target_id}`, category: 'platform', severity: 'warning',
      title: `Small verification sample: ${g.target_id} (${g.final.decided} decided verdicts, fewer than 20)`,
      detail: `Independent check #${g.campaign_id}: only items individually confirmed in the re-check may be released on the AI-checked basis; a larger check is needed for a precision figure.`,
      link: '#/system-health', capability: 'health:view' });
  }
  const d = await databaseHealth(db);
  if (!d.ok) out.push({ key: 'db:unavailable', category: 'platform', severity: 'critical', title: 'The database does not answer', detail: (d as any).error ?? null, link: '#/system-health', capability: 'health:view' });
  const w = await workerHealth(db);
  if (w.status === 'stale') out.push({ key: 'worker:stale', category: 'platform', severity: 'critical', title: 'The worker has not run a job for more than ' + WORKER_STALE_MINUTES + ' minutes',
    detail: `Last tick ${w.last_tick_at}. Scheduled jobs and the queue wait until it runs again.`, link: '#/system-health', capability: 'health:view' });
  const q = await queueHealth(db);
  if ((q.lag_s ?? 0) > QUEUE_LAG_WARN_MINUTES * 60) out.push({ key: 'queue:lag', category: 'platform', severity: 'warning', title: `Queue jobs have waited ${Math.round((q.lag_s ?? 0) / 60)} minutes to start`,
    detail: `${q.ready} job(s) ready to run; the oldest since ${q.oldest_ready_at}.`, link: '#/system-health', capability: 'health:view' });
  if (q.expired_leases > 0) out.push({ key: 'queue:expired_leases', category: 'platform', severity: 'warning', title: `${q.expired_leases} running queue job(s) lost their lease`,
    detail: 'The next run of the queue takes them back (restart safety); if this stays, a worker stopped in the middle of a job.', link: '#/jobs', capability: 'jobs:view' });
  for (const j of await jobsHealth(db)) {
    if (['failed', 'interrupted', 'dead'].includes(j.last_status)) out.push({ key: `job:${j.kind}:${j.name}`, category: 'jobs', severity: 'warning', title: `Job failed: ${j.label}`,
      detail: j.last_error ?? `Last run ${j.last_status}${j.last_run_at ? ` at ${j.last_run_at}` : ''}.`, link: `#/jobs/${j.kind}/${encodeURIComponent(j.name)}`, capability: 'jobs:view' });
  }
  if (q.dead_letter > 0) out.push({ key: 'queue:dead_letter', category: 'jobs', severity: 'warning', title: `${q.dead_letter} job(s) in the dead letter`,
    detail: 'Failed after their last attempt; retry or discard them with a note in Settings → Automation.', link: '#/jobs', capability: 'jobs:view' });
  // aipolicy 2.0 Phase 1: one alert per budget threshold reached this month (ai/budget.ts; docs/COST-CONTROLS.md §2).
  for (const a of await budgetAlerts(db).catch(() => [])) out.push({ key: a.key, category: 'budget', severity: a.severity, title: a.title, detail: a.detail, link: '#/cost-control', capability: 'finance:view' });
  const n = await networkHealth(db);
  for (const r of n.runs) if (r.tripped_last_run) out.push({ key: `network:${r.table}`, category: 'platform', severity: 'warning', title: `Network outage stopped the last run: ${r.label}`,
    detail: r.error, link: '#/system-health', capability: 'health:view' });
  out.push(...backupChecks());   // WP7.2: the status file of the backup container (none without BACKUP_STATUS_FILE)
  // Technical backbone review of 1 Dec 2026: stale targets and broken sources (aip_target_status), and the migration guard.
  out.push(...await targetChecks(db).catch(() => []));
  const m = await migrationStatus(db).catch(() => null);
  if (m?.checksum_mismatch.length) out.push({ key: 'migrations:checksum_mismatch', category: 'platform', severity: 'warning', title: `${m.checksum_mismatch.length} applied migration file(s) changed after they were applied`,
    detail: `${m.checksum_mismatch.join(', ')} — a migration is frozen once applied (docs/architecture/MIGRATIONS.md).`, link: '#/system-health', capability: 'health:view' });
  if (m?.out_of_order.length) out.push({ key: 'migrations:out_of_order', category: 'platform', severity: 'critical', title: `${m.out_of_order.length} pending migration file(s) numbered below the highest applied one`,
    detail: m.out_of_order.join(', '), link: '#/system-health', capability: 'health:view' });
  return out;
}

/** The whole health page. */
export async function healthReport(db: Db, cfg: Config) {
  const [database, worker, queue, jobs, storage, network, audit, ai] = [await databaseHealth(db), await workerHealth(db), await queueHealth(db), await jobsHealth(db),
    await storageHealth(db), await networkHealth(db), await auditHealth(db), await aiHealth(db, cfg)];
  const checks = [...(await platformChecks(db)), ...(await securityChecks(db, cfg))];
  const targets = await targetStatus(db).catch(() => []);
  const migrations = await migrationStatus(db).catch(() => null);
  const reviewSync = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'review.last_sync'`)).rows[0]?.value ?? null;
  const search = await one(db, `SELECT count(*)::int AS documents, max(indexed_at) AS last FROM search_documents`).catch(() => null);
  const alerts = (await db.query<any>(`SELECT key, category, severity, title, first_seen_at, last_seen_at, notified_at, notified_count FROM sys_alerts WHERE resolved_at IS NULL ORDER BY severity, first_seen_at`)).rows
    .map((r) => ({ ...r, first_seen_at: iso(r.first_seen_at), last_seen_at: iso(r.last_seen_at), notified_at: iso(r.notified_at) }));
  const lastCheck = (await db.query<{ at: unknown }>(`SELECT max(started_at) AS at FROM job_runs WHERE job = 'system-health' AND ok`)).rows[0]?.at ?? null;
  return {
    checked_at: new Date().toISOString(),
    overall: checks.some((c) => c.severity === 'critical') ? 'critical' : checks.length ? 'warning' : 'ok',
    database, worker, queue, jobs, storage, network, audit, ai, targets, migrations,
    email: { configured: !!cfg.mail?.smtpUrl, note: cfg.mail?.smtpUrl ? 'An e-mail service is configured (SMTP_URL).' : 'No e-mail service is configured: mail (including alerts) is logged, not sent. The owner has not chosen a provider yet.' },
    backups: backupHealth(),   // WP7.2 (backup-status.ts): 'not_known' without BACKUP_STATUS_FILE
    review_sync: reviewSync, search_index: search ? { documents: search.documents, last_indexed_at: iso(search.last) } : null,
    checks, open_alerts: alerts, last_alert_check_at: iso(lastCheck),
  };
}
