// The monthly monitoring run: one auditable object per month (intel_verification_runs, kind 'monthly').
//
// What a run does, country by country:
//   1. discovery   queue the existing source-discovery job for the country (queue.ts / discovery.ts);
//   2. crawl       queue crawls of the country's Hub sources (queue.ts enqueueCountry) and wait for them through the queue;
//   3. verify      recheck the country's published records and pending proposals through the verification engine
//                  (kind 'recheck', scoped to the country). If the engine is not installed, the official pages of the
//                  published records are queued for re-reading with the existing "recheck" job, and the run says so;
//   4. collect     count what changed during the run: new candidates, changed documents, status changes, failed sources.
// At the end the archive is written (archive.ts): internal and public workbooks, CSVs, the monthly report, the run log.
//
// Rules this file keeps:
//   - It does not crawl, extract or publish anything itself. Candidates stay proposals; the only way anything becomes
//     public during a run is the Hub's existing automatic-publication rule (records.ts), which this file never touches.
//   - Non-blocking: nothing here waits. A run is advanced by a worker tick (worker.ts job "hub-monthly", every minute);
//     each tick looks at the queue, moves every country one step if it can, saves, and returns.
//   - Resumable and idempotent: all state is in the run row (progress jsonb). A tick after a crash continues where the
//     last one stopped; a finished country is never redone unless an administrator asks for it.
//   - One failing country or source never fails the run: it is recorded and the run goes on. Final status:
//     completed (no country failed), partial (some failed: listed in stats.failures), failed (every country failed).
//   - One run per month: the unique index on period makes a second run impossible; starting again returns the first.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import type { Ai } from '../ai/llm.js';
import type { Fetcher } from '../news/ingest.js';
import { withJobLock } from '../job-lock.js';
import { enqueue, enqueueCountry } from './queue.js';
import { buildDataset, workbookBuffer, csvFiles, coverLines, type Dataset, type RunRef } from './export-workbook.js';
import { storeFile, registerOriginals, storageRoot, type ArchiveRow } from './archive.js';
import { log, redact } from '../core/log.js';

export const MONTHLY_JOB = 'hub-monthly';
export const MONTHLY_ENGINE = 'monthly-run 1.0';
const TERMINAL_JOB = new Set(['succeeded', 'failed', 'cancelled']);
const TERMINAL_RUN = new Set(['completed', 'partial', 'failed', 'cancelled']);

// ---------------------------------------------------------------- settings and schedule
export interface MonthlySettings { enabled: boolean; day: number; hour: number; concurrency: number; catchupDays: number; countryTimeoutHours: number }
export const MONTHLY_DEFAULTS: MonthlySettings = { enabled: true, day: 1, hour: 0, concurrency: 6, catchupDays: 3, countryTimeoutHours: 12 };
const int = (v: unknown, min: number, max: number, d: number) => (Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? (v as number) : d);
export function normaliseSettings(v: any): MonthlySettings {
  const d = MONTHLY_DEFAULTS;
  return { enabled: typeof v?.enabled === 'boolean' ? v.enabled : d.enabled, day: int(v?.day, 1, 28, d.day), hour: int(v?.hour, 0, 23, d.hour), concurrency: int(v?.concurrency, 1, 40, d.concurrency),
    catchupDays: int(v?.catchupDays, 1, 27, d.catchupDays), countryTimeoutHours: int(v?.countryTimeoutHours, 1, 240, d.countryTimeoutHours) };
}
export async function monthlySettings(db: Db): Promise<MonthlySettings> {
  return normaliseSettings((await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'intel.monthly'`)).rows[0]?.value);
}
export async function setMonthlySettings(db: Db, patch: Partial<MonthlySettings>, by: string): Promise<MonthlySettings> {
  const next = normaliseSettings({ ...(await monthlySettings(db)), ...patch });
  await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ('intel.monthly', $1::jsonb, $2, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [JSON.stringify(next), by]);
  return next;
}

export const periodOf = (d: Date) => d.toISOString().slice(0, 7);
/** The monitoring period a run started at `now` covers: the previous calendar month (UTC). */
export const previousPeriod = (now: Date) => periodOf(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)));
/** This month's trigger moment: the configured day and hour, UTC. */
export const triggerOf = (now: Date, s: Pick<MonthlySettings, 'day' | 'hour'>) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), s.day, s.hour, 0, 0));
/**
 * The period whose run the schedule wants started at `now`, or null. The schedule fires from the trigger moment
 * (day, hour UTC) for `catchupDays` days, so a worker that was down at midnight on the 1st still starts the run when
 * it comes back, but a worker first deployed in the middle of a month does not start a run nobody asked for.
 * Starting is idempotent (one run per period), so being "due" for several days starts exactly one run.
 */
export function scheduledPeriod(now: Date, s: MonthlySettings): string | null {
  if (!s.enabled) return null;
  const t = triggerOf(now, s).getTime();
  return now.getTime() >= t && now.getTime() < t + s.catchupDays * 864e5 ? previousPeriod(now) : null;
}
/**
 * For the two databases that follow the Hub's schedule (the Algorithm Register and the Incident Map): the trigger
 * moment whose catch-up window `now` is in, or null. Unlike scheduledPeriod it also looks at LAST month's trigger, so
 * a schedule late in the month (day 28 with three catch-up days) keeps its whole window across the month end.
 */
export function openTrigger(now: Date, s: MonthlySettings): Date | null {
  if (!s.enabled) return null;
  for (const back of [0, 1]) {
    const t = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, s.day, s.hour, 0, 0));
    if (now.getTime() >= t.getTime() && now.getTime() < t.getTime() + s.catchupDays * 864e5) return t;
  }
  return null;
}
/** The next trigger moment after `now`. */
export function nextScheduled(now: Date, s: MonthlySettings): Date | null {
  if (!s.enabled) return null;
  const t = triggerOf(now, s);
  return now.getTime() < t.getTime() ? t : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, s.day, s.hour, 0, 0));
}

// ---------------------------------------------------------------- the verification engine (another module; may be absent)
export interface VerifyScope { countries: string[]; record_ids: string[]; institution_ids: string[] }
/**
 * One slice of verification work for a country. Called with runId = null to create the 'recheck' run, then again with the
 * id it returned until the status is final. It must come back within about `budgetMs`, so a tick never holds the worker.
 */
export type VerifyStep = (db: Db, ai: Ai | null, o: { runId: string | null; label: string; scope: VerifyScope; by: string; budgetMs: number; fetcher?: Fetcher }) => Promise<{ id: string | null; status: string; error?: string | null }>;
let engine: VerifyStep | null | undefined;
/**
 * The adapter to src/intel/verify.ts, loaded at run time so this file works whether or not the engine is installed.
 * It prefers the engine's resumable pair (createRun + runVerification with shouldStop), which fits a tick; with only
 * startVerification it calls that once (the engine then decides how long it takes).
 */
export async function verificationEngine(): Promise<VerifyStep | null> {
  if (engine !== undefined) return engine;
  engine = null;
  const here = path.dirname(fileURLToPath(import.meta.url));
  if (['verify.js', 'verify.ts'].some((f) => fs.existsSync(path.join(here, f)))) {
    try {
      const spec = './verify.js';
      const mod: any = await import(/* @vite-ignore */ spec);
      if (typeof mod.createRun === 'function' && typeof mod.runVerification === 'function') {
        engine = async (db, ai, o) => {
          const id: string = o.runId ?? await mod.createRun(db, { kind: 'recheck', label: o.label, scope: o.scope, by: o.by });
          const until = Date.now() + o.budgetMs;
          const r = await mod.runVerification(db, ai, id, { shouldStop: () => Date.now() > until, ...(o.fetcher ? { fetcher: o.fetcher } : {}) });
          return { id, status: String(r?.status ?? 'completed'), ...(r?.error ? { error: String(r.error) } : {}) };
        };
      } else if (typeof mod.startVerification === 'function') {
        engine = async (db, ai, o) => {
          if (o.runId) { const v = (await db.query<{ status: string; error: string | null }>(`SELECT status, error FROM intel_verification_runs WHERE id = $1`, [o.runId])).rows[0]; return { id: o.runId, status: v?.status ?? 'failed', error: v?.error ?? 'run not found' }; }
          const r: any = await mod.startVerification(db, ai, { kind: 'recheck', label: o.label, scope: o.scope, by: o.by });
          return { id: typeof r === 'string' ? r : r?.id ?? null, status: String(r?.status ?? 'completed') };
        };
      }
    } catch (e) { log('warn', 'hub monthly: the verification engine could not be loaded', { component: 'hub-monthly', error: (e as Error).name, detail: redact((e as Error).message, 200) }); }
  }
  if (!engine) log('warn', 'hub monthly: verification engine not available; records are not rechecked against their sources, official pages are re-read by the recheck job instead', { component: 'hub-monthly' });
  return engine;
}
export const resetVerificationEngine = () => { engine = undefined; };

// ---------------------------------------------------------------- types
export interface MonthlyDeps { ai: Ai | null; now?: () => Date; /** undefined = load the engine if installed; null = none */ verify?: VerifyStep | null; storageDir?: string; fetcher?: Fetcher;
  /** How long one country's verification may work inside one tick (default 40 s). */ verifyBudgetMs?: number }
export type CountryState = 'queued' | 'running' | 'done' | 'failed';
export interface CountryProgress {
  state: CountryState; stage?: 'discovery' | 'crawl' | 'verify'; attempts: number; started_at?: string; finished_at?: string;
  jobs: { discovery: number | null; crawl: number[]; recheck: number[] }; verify_run_id?: string | null; verify_scope?: VerifyScope; verification?: string;
  counts: Record<string, number>; failed_sources: { id: string; name: string; error: string }[]; warnings: string[]; error?: string;
}
export interface Progress { stage: 'countries' | 'finalising' | 'done'; order: string[]; countries: Record<string, CountryProgress>; log: { at: string; level: 'info' | 'warn' | 'error'; message: string }[] }
export interface MonthlyRun {
  id: string; kind: string; label: string; period: string; status: string; scope: { countries: 'all' | string[] }; progress: Progress; stats: Record<string, any>; error: string | null; requested_by: string;
  created_at: string; started_at: string | null; finished_at: string | null;
}
const COLS = `id::text AS id, kind, label, period, status, scope, progress, stats, error, requested_by, created_at, started_at, finished_at`;
const blank = (): CountryProgress => ({ state: 'queued', attempts: 0, jobs: { discovery: null, crawl: [], recheck: [] }, counts: {}, failed_sources: [], warnings: [] });
const nowOf = (deps: Pick<MonthlyDeps, 'now'>) => (deps.now ?? (() => new Date()))();
const tag = (period: string) => `monthly ${period}`;
function note(p: Progress, at: Date, level: 'info' | 'warn' | 'error', message: string) {
  p.log.push({ at: at.toISOString(), level, message: message.slice(0, 500) });
  if (p.log.length > 2000) p.log.splice(0, p.log.length - 2000);
}

export async function getRun(db: Db, id: string): Promise<MonthlyRun | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  return (await db.query<MonthlyRun>(`SELECT ${COLS} FROM intel_verification_runs WHERE id = $1 AND kind = 'monthly'`, [id])).rows[0] ?? null;
}
export async function runForPeriod(db: Db, period: string): Promise<MonthlyRun | null> {
  return (await db.query<MonthlyRun>(`SELECT ${COLS} FROM intel_verification_runs WHERE period = $1 AND kind = 'monthly'`, [period])).rows[0] ?? null;
}
async function save(db: Db, run: MonthlyRun) {
  await db.query(`UPDATE intel_verification_runs SET progress = $2::jsonb, stats = $3::jsonb WHERE id = $1`, [run.id, JSON.stringify(run.progress), JSON.stringify(run.stats)]);
}

// ---------------------------------------------------------------- start
/**
 * Start the monthly run for a period (default: the previous calendar month). If a run for that period already exists,
 * in any state, it is returned unchanged with created = false: there is never a second run for a month.
 * `countries` limits the run to some countries (a dry run, or a regional cycle); the default is every jurisdiction.
 */
export async function startMonthlyRun(db: Db, deps: MonthlyDeps, o: { period?: string; by: string; countries?: string[] }): Promise<{ run: MonthlyRun; created: boolean }> {
  const now = nowOf(deps);
  const period = o.period ?? previousPeriod(now);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw Object.assign(new Error('period must be YYYY-MM'), { code: 'invalid' });
  const existing = await runForPeriod(db, period);
  if (existing) return { run: existing, created: false };
  const all = (await db.query<{ code: string }>(`SELECT code FROM countries ORDER BY priority, code`)).rows.map((r) => r.code);
  const wanted = o.countries?.length ? [...new Set(o.countries.map((c) => c.toUpperCase()))] : null;
  const unknown = wanted?.filter((c) => !all.includes(c)) ?? [];
  if (unknown.length) throw Object.assign(new Error(`unknown country code: ${unknown.join(', ')}`), { code: 'invalid' });
  const order = wanted ? all.filter((c) => wanted.includes(c)) : all;
  const progress: Progress = { stage: 'countries', order, countries: Object.fromEntries(order.map((c) => [c, blank()])), log: [] };
  note(progress, now, 'info', `Monthly run for ${period} started by ${o.by}: ${order.length} jurisdiction(s)${wanted ? ` (limited to ${order.join(', ')})` : ''}`);
  const { rows } = await db.query<MonthlyRun>(`INSERT INTO intel_verification_runs (kind, label, period, status, scope, progress, stats, requested_by, engine, started_at)
    VALUES ('monthly', $1, $2, 'running', $3::jsonb, $4::jsonb, '{}'::jsonb, $5, $6, now()) ON CONFLICT DO NOTHING RETURNING ${COLS}`,
    [`Monthly monitoring ${period}`, period, JSON.stringify({ countries: wanted ? order : 'all' }), JSON.stringify(progress), o.by, MONTHLY_ENGINE]);
  // Lost a race with another start for the same month: the unique index refused the insert; return the winner.
  if (!rows[0]) return { run: (await runForPeriod(db, period))!, created: false };
  // The newsroom bridge and outlet promotion run once per cycle (the existing "discover" job; a no-op if one is already open).
  await enqueue(db, { type: 'discover', priority: 6, requested_by: tag(period) }).catch(() => null);
  return { run: rows[0], created: true };
}

// ---------------------------------------------------------------- one country, one step
async function countrySources(db: Db, code: string): Promise<string[]> {
  return (await db.query<{ id: string }>(`SELECT DISTINCT s.id FROM news_sources s LEFT JOIN intel_source_countries sc ON sc.source_id = s.id
    WHERE s.hub AND s.active AND s.deleted_at IS NULL AND (s.country = $1 OR sc.country = $1)`, [code])).rows.map((r) => r.id);
}
type JobRow = { id: number; status: string; attempts: number; error: string | null; source_id: string | null; source: string | null };
async function jobsOf(db: Db, ids: number[]): Promise<JobRow[]> {
  if (!ids.length) return [];
  return (await db.query<JobRow>(`SELECT j.id::int AS id, j.status, j.attempts::int AS attempts, j.error, j.source_id, s.name AS source FROM intel_jobs j LEFT JOIN news_sources s ON s.id = j.source_id WHERE j.id = ANY($1::bigint[])`, [ids])).rows;
}
/** A job still worth waiting for: running, or queued and not yet tried. A job that failed and waits for its retry does not hold the country back. */
const pending = (j: JobRow) => j.status === 'running' || j.status === 'paused' || (j.status === 'queued' && !(j.attempts > 0 && j.error));
/** Documents of the country still in first-time processing (retries after a failure do not hold the country back). */
async function processingOpen(db: Db, code: string, sources: string[]) {
  return (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_jobs j JOIN intel_documents d ON d.id = j.document_id
    WHERE j.type = 'process_document' AND (j.status = 'running' OR (j.status = 'queued' AND j.attempts = 0)) AND (d.country = $1 OR d.source_id = ANY($2::text[]))`, [code, sources])).rows[0]!.n;
}

async function beginCountry(db: Db, run: MonthlyRun, code: string, now: Date) {
  const c = run.progress.countries[code]!;
  Object.assign(c, { ...blank(), state: 'running', stage: 'discovery', attempts: c.attempts + 1, started_at: now.toISOString() });
  const kind = (await db.query<{ kind: string }>(`SELECT kind FROM countries WHERE code = $1`, [code])).rows[0]?.kind;
  if (kind !== 'country') return;   // EU, INT: no country-level source discovery; the next tick goes on to the crawl
  const id = await enqueue(db, { type: 'discover_sources', country: code, priority: 3, requested_by: tag(run.period) });
  c.jobs.discovery = id ?? (await db.query<{ id: number }>(`SELECT id::int AS id FROM intel_jobs WHERE type = 'discover_sources' AND country = $1 AND status IN ('queued','running') ORDER BY id DESC LIMIT 1`, [code])).rows[0]?.id ?? null;
}

async function collectCountry(db: Db, run: MonthlyRun, code: string, c: CountryProgress) {
  const crawl = await jobsOf(db, c.jobs.crawl);
  const failed = new Map<string, { id: string; name: string; error: string }>();
  for (const j of crawl) if (j.source_id && (j.status === 'failed' || j.status === 'cancelled' || (j.status === 'queued' && j.error)))
    failed.set(j.source_id, { id: j.source_id, name: j.source ?? j.source_id, error: (j.status === 'queued' ? `failed, retry pending: ${j.error}` : j.status === 'cancelled' ? 'cancelled' : j.error ?? 'failed').slice(0, 300) });
  if (c.jobs.crawl.length) for (const e of (await db.query<any>(`SELECT DISTINCT ON (e.source_id) e.source_id, s.name, e.message, e.http_status FROM intel_source_events e JOIN news_sources s ON s.id = e.source_id
      WHERE e.job_id = ANY($1::bigint[]) AND NOT e.ok ORDER BY e.source_id, e.id DESC`, [c.jobs.crawl])).rows)
    if (!failed.has(e.source_id)) failed.set(e.source_id, { id: e.source_id, name: e.name, error: String(e.message ?? `HTTP ${e.http_status ?? '?'}`).slice(0, 300) });
  c.failed_sources = [...failed.values()];
  const sources = await countrySources(db, code);
  const one = async (sql: string, p: unknown[]) => (await db.query<{ n: number }>(sql, p)).rows[0]?.n ?? 0;
  const w = [code, run.started_at];
  c.counts = {
    sources: sources.length,
    sources_checked: crawl.length,
    sources_failed: c.failed_sources.length,
    sources_inaccessible: await one(`SELECT count(*)::int AS n FROM news_sources WHERE id = ANY($1::text[]) AND robots_status = 'disallowed'`, [sources]),
    documents_new: await one(`SELECT count(*)::int AS n FROM intel_documents WHERE (country = $1 OR source_id = ANY($3::text[])) AND first_seen_at >= $2`, [...w, sources]),
    documents_changed: await one(`SELECT count(*)::int AS n FROM intel_documents WHERE (country = $1 OR source_id = ANY($3::text[])) AND changed_at >= $2`, [...w, sources]),
    documents_in_processing: await one(`SELECT count(*)::int AS n FROM intel_jobs j JOIN intel_documents d ON d.id = j.document_id WHERE j.type = 'process_document' AND j.status IN ('queued','running') AND (d.country = $1 OR d.source_id = ANY($2::text[]))`, [code, sources]),
    new_candidates: await one(`SELECT count(*)::int AS n FROM intel_proposals WHERE country = $1 AND created_at >= $2 AND action = 'create'`, w),
    proposed_updates: await one(`SELECT count(*)::int AS n FROM intel_proposals WHERE country = $1 AND created_at >= $2 AND action = 'update'`, w),
    published_by_automatic_rule: await one(`SELECT count(*)::int AS n FROM intel_proposals WHERE country = $1 AND created_at >= $2 AND auto AND status = 'approved'`, w),
    record_changes: await one(`SELECT count(*)::int AS n FROM intel_record_versions v JOIN intel_records r ON r.id = v.record_id WHERE r.country = $1 AND v.at >= $2 AND v.version > 1`, w),
    status_changes: await one(`SELECT count(*)::int AS n FROM intel_record_versions v JOIN intel_records r ON r.id = v.record_id WHERE r.country = $1 AND v.at >= $2 AND v.version > 1 AND v.changes @> '[{"field":"status"}]'::jsonb`, w),
    published_records: await one(`SELECT count(*)::int AS n FROM intel_records WHERE country = $1 AND state = 'published' AND deleted_at IS NULL`, [code]),
    awaiting_review: await one(`SELECT count(*)::int AS n FROM intel_proposals WHERE country = $1 AND status = 'pending'`, [code]),
    verification_decisions: c.verify_run_id ? await one(`SELECT count(*)::int AS n FROM intel_record_verifications WHERE run_id = $1`, [c.verify_run_id]) : 0,
    verified: c.verify_run_id ? await one(`SELECT count(*)::int AS n FROM intel_record_verifications WHERE run_id = $1 AND outcome IN ('verified_primary','verified_multiple')`, [c.verify_run_id]) : 0,
    official_pages_reread: c.jobs.recheck.length,
  };
}

async function advanceCountry(db: Db, deps: MonthlyDeps, run: MonthlyRun, code: string, s: MonthlySettings, now: Date) {
  const c = run.progress.countries[code]!;
  const fail = (error: string) => { Object.assign(c, { state: 'failed', error: error.slice(0, 500), finished_at: now.toISOString() }); note(run.progress, now, 'error', `${code}: ${error}`); };
  if (c.started_at && now.getTime() - new Date(c.started_at).getTime() > s.countryTimeoutHours * 3_600_000) {
    await collectCountry(db, run, code, c).catch(() => null);
    return fail(`timed out after ${s.countryTimeoutHours} h in stage "${c.stage}" (jobs still open in the queue; is the worker's "hub" job running?)`);
  }
  if (c.stage === 'discovery') {
    const d = c.jobs.discovery ? (await jobsOf(db, [c.jobs.discovery]))[0] : null;
    if (d && !TERMINAL_JOB.has(d.status) && pending(d)) return;
    if (d && d.status !== 'succeeded') c.warnings.push(`source discovery ${d.status === 'queued' ? 'failed (retry pending)' : d.status}: ${d.error ?? 'no detail'}`.slice(0, 300));
    // Crawl: one job per Hub source of the country (the existing queue function). A source that already has an open
    // crawl keeps it (one open crawl per source); that job is watched instead.
    await enqueueCountry(db, code, tag(run.period));
    const sources = await countrySources(db, code);
    c.jobs.crawl = sources.length ? (await db.query<{ id: number }>(`SELECT id::int AS id FROM intel_jobs WHERE type = 'crawl_source' AND status IN ('queued','running') AND source_id = ANY($1::text[])`, [sources])).rows.map((r) => r.id) : [];
    c.stage = 'crawl';
    if (!sources.length) c.warnings.push('no active Hub source is registered for this jurisdiction');
    return;
  }
  if (c.stage === 'crawl') {
    const jobs = await jobsOf(db, c.jobs.crawl);
    if (jobs.some(pending)) return;
    const sources = await countrySources(db, code);
    if (await processingOpen(db, code, sources)) return;
    if (jobs.length && jobs.every((j) => j.status !== 'succeeded')) { await collectCountry(db, run, code, c); return fail(`none of the ${jobs.length} source crawl(s) succeeded`); }
    c.stage = 'verify';
    return;
  }
  if (c.stage === 'verify') {
    // Verification: a separate stage. Candidates found by the crawl stay proposals whatever it returns.
    const verify = deps.verify === undefined ? await verificationEngine() : deps.verify;
    if (verify) {
      if (!c.verify_run_id && !TERMINAL_RUN.has(c.verification ?? '')) {
        const scope: VerifyScope = { countries: [code],
          record_ids: (await db.query<{ id: string }>(`SELECT id FROM intel_records WHERE country = $1 AND state = 'published' AND deleted_at IS NULL AND merged_into IS NULL`, [code])).rows.map((r) => r.id),
          institution_ids: (await db.query<{ id: string }>(`SELECT id FROM intel_institutions WHERE country = $1 AND state = 'published' AND deleted_at IS NULL`, [code])).rows.map((r) => r.id) };
        const waiting = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_proposals WHERE coalesce(country, 'INT') = $1 AND action = 'create' AND status IN ('pending','needs_research')`, [code])).rows[0]!.n;
        if (!waiting && !scope.record_ids.length && !scope.institution_ids.length) c.verification = 'nothing to verify: no published record, institution or pending candidate';
        else c.verify_scope = scope;
      }
      if (c.verify_scope) {
        const r = await verify(db, deps.ai, { runId: c.verify_run_id ?? null, label: `Monthly ${run.period}: recheck ${code}`, scope: c.verify_scope, by: tag(run.period), budgetMs: deps.verifyBudgetMs ?? 40_000, fetcher: deps.fetcher });
        c.verify_run_id = r.id;
        c.verification = r.status;
        if (!TERMINAL_RUN.has(r.status)) return;   // more to do: the next tick continues the same verification run
        delete c.verify_scope;
        if (r.status === 'failed' || r.status === 'cancelled') { await collectCountry(db, run, code, c); return fail(`verification ${r.status}${r.error ? `: ${r.error}` : ''}`); }
        if (r.status === 'partial') c.warnings.push('verification finished with some subjects undecided (see the verification run)');
      }
    } else {
      if (!c.verification) {
        const recs = (await db.query<{ id: string }>(`SELECT id FROM intel_records WHERE country = $1 AND state = 'published' AND deleted_at IS NULL AND official_url IS NOT NULL ORDER BY last_verified_at NULLS FIRST LIMIT 200`, [code])).rows;
        for (const r of recs) { const id = await enqueue(db, { type: 'recheck', record_id: r.id, country: code, priority: 5, requested_by: tag(run.period) }); if (id) c.jobs.recheck.push(id); }
        c.verification = 'verification engine not available: no source checks were made; the official pages of published records were queued for re-reading instead';
        return;
      }
      if ((await jobsOf(db, c.jobs.recheck)).some(pending)) return;
      if (await processingOpen(db, code, await countrySources(db, code))) return;
    }
    await collectCountry(db, run, code, c);
    Object.assign(c, { state: 'done', finished_at: now.toISOString() });
    delete c.error;
    note(run.progress, now, c.failed_sources.length || c.warnings.length ? 'warn' : 'info',
      `${code}: done. ${c.counts.sources_checked} source(s) checked, ${c.counts.sources_failed} failed, ${c.counts.new_candidates} new candidate(s), ${c.counts.documents_changed} changed document(s), ${c.counts.status_changes} status change(s)`);
  }
}

// ---------------------------------------------------------------- finishing: statistics, archive
const SUM = ['sources_checked', 'sources_failed', 'sources_inaccessible', 'documents_new', 'documents_changed', 'documents_in_processing', 'new_candidates', 'proposed_updates', 'published_by_automatic_rule', 'record_changes',
  'status_changes', 'verification_decisions', 'verified', 'official_pages_reread'];
async function runStats(db: Db, run: MonthlyRun, now: Date) {
  const cs = Object.entries(run.progress.countries);
  const totals: Record<string, number> = Object.fromEntries(SUM.map((k) => [k, 0]));
  for (const [, c] of cs) for (const k of SUM) totals[k]! += c.counts[k] ?? 0;
  const ai = (await db.query<any>(`SELECT count(*)::int AS calls, count(*) FILTER (WHERE NOT ok)::int AS failed, coalesce(sum(input_tokens), 0)::int AS input_tokens, coalesce(sum(output_tokens), 0)::int AS output_tokens,
      coalesce(sum(cost_usd), 0)::float AS cost_usd, count(*) FILTER (WHERE ok AND cost_usd IS NULL)::int AS unpriced_calls FROM ai_runs WHERE at >= $1 AND (task LIKE 'intel.%' OR task ILIKE '%verif%')`, [run.started_at])).rows[0];
  const jobs = (await db.query<any>(`SELECT type, status, count(*)::int AS n FROM intel_jobs WHERE requested_by = $1 GROUP BY 1, 2 ORDER BY 1, 2`, [tag(run.period)])).rows;
  const one = async (sql: string) => (await db.query<{ n: number }>(sql)).rows[0]?.n ?? 0;
  return {
    ...run.stats,
    countries: { total: cs.length, done: cs.filter(([, c]) => c.state === 'done').length, failed: cs.filter(([, c]) => c.state === 'failed').length },
    totals,
    awaiting_review: await one(`SELECT count(*)::int AS n FROM intel_proposals WHERE status = 'pending'`),
    published_records: await one(`SELECT count(*)::int AS n FROM intel_records WHERE state = 'published' AND deleted_at IS NULL AND merged_into IS NULL`),
    failures: {
      countries: cs.filter(([, c]) => c.state === 'failed').map(([code, c]) => ({ code, error: c.error ?? 'failed' })),
      sources: cs.flatMap(([code, c]) => c.failed_sources.map((f) => ({ country: code, ...f }))).slice(0, 1000),
    },
    warnings: cs.flatMap(([code, c]) => c.warnings.map((w) => `${code}: ${w}`)).slice(0, 500),
    jobs, failed_jobs: jobs.filter((j: any) => j.status === 'failed').reduce((a: number, j: any) => a + j.n, 0),
    ai: { ...ai, note: 'AI calls of the Hub extraction and verification tasks made during the run window (ai_runs); cost is 0 for calls of models without a configured price (see unpriced_calls)' },
    computed_at: now.toISOString(),
  };
}

const pctLine = (label: string, a: number, b: number) => `- ${label}: **${a} of ${b}**${b ? ` (${Math.round((a / b) * 1000) / 10} %)` : ''}`;
export function monthlyReport(run: MonthlyRun, internal: Dataset, pub: Dataset): string {
  const s = run.stats, t = s.totals ?? {}, ci = internal.coverage, cp = pub.coverage;
  const changes = internal.sheets.find((x) => x.name === 'Monthly Changes')!.rows as any[];
  const list = (rows: any[], max = 60) => (rows.length ? [...rows.slice(0, max).map((r) => `- ${r.country_code ?? 'INT'} · ${String(r.title ?? '').replace(/\s+/g, ' ').slice(0, 160)} (${r.subject_type} \`${r.id}\`${r.publication_state ? `, ${r.publication_state}` : ''})${r.detail ? `: ${String(r.detail).slice(0, 200)}` : ''}`),
    ...(rows.length > max ? [`- … and ${rows.length - max} more (see the "Monthly Changes" sheet of the internal workbook)`] : [])] : ['- None recorded during this run.']);
  const cs = Object.entries(run.progress.countries);
  return [
    `# Monthly monitoring report: ${run.period}`, '',
    `Internal document. Run \`${run.id}\`, status **${run.status}**, started ${run.started_at ? new Date(run.started_at).toISOString() : '-'}, finished ${run.finished_at ? new Date(run.finished_at).toISOString() : '-'}. Dataset version ${internal.datasetVersion}.`,
    `Scope: ${run.scope.countries === 'all' ? 'all jurisdictions in scope' : `limited to ${(run.scope.countries as string[]).join(', ')}`}. Requested by ${run.requested_by}.`, '',
    'Candidates found by monitoring are proposals awaiting verification: nothing in this report is published because of the run itself.', '',
    '## New developments (candidates and newly published records)', ...list(changes.filter((r) => r.change === 'new')), '',
    '## Changes to existing records', ...list(changes.filter((r) => r.change === 'changed')), '',
    '## Superseded', ...list(changes.filter((r) => r.change === 'superseded')), '',
    '## Verified and unresolved, with denominators',
    'Public dataset (published records):', pctLine('with a verification decision', cp.assessed, cp.denominator), pctLine('verified (primary source or several sources)', cp.verified, cp.denominator),
    pctLine('partially verified', cp.partially_verified, cp.denominator), pctLine('not yet verified', cp.not_yet_verified, cp.denominator), '',
    'Internal dataset (published records, unpublished records and candidates awaiting verification):', pctLine('with a verification decision', ci.assessed, ci.denominator), pctLine('verified (primary source or several sources)', ci.verified, ci.denominator),
    pctLine('partially verified', ci.partially_verified, ci.denominator), pctLine('contradicted by a source', ci.contradicted, ci.denominator), pctLine('source could not be accessed or link broken', ci.access_blocked + ci.broken_link, ci.denominator),
    pctLine('not yet verified', ci.not_yet_verified, ci.denominator), '',
    `Verification decisions made by this run: ${t.verification_decisions ?? 0} (${t.verified ?? 0} verified). "Not yet verified" means no check has been made; it is not a negative result.`, '',
    '## Failed source checks',
    ...(s.failures?.sources?.length ? s.failures.sources.slice(0, 200).map((f: any) => `- ${f.country} · ${f.name} (\`${f.id}\`): ${f.error}`) : ['- No source failed.']),
    ...(s.failures?.countries?.length ? ['', 'Jurisdictions that failed:', ...s.failures.countries.map((f: any) => `- ${f.code}: ${f.error}`)] : []),
    ...(s.warnings?.length ? ['', 'Warnings:', ...s.warnings.slice(0, 100).map((w: string) => `- ${w}`)] : []), '',
    '## Country-level summary', '',
    '| Jurisdiction | State | Sources checked | Sources failed | New candidates | Changed documents | Status changes | Decisions | Awaiting review |', '|---|---|---:|---:|---:|---:|---:|---:|---:|',
    ...cs.map(([code, c]) => `| ${code} | ${c.state} | ${c.counts.sources_checked ?? 0} | ${c.counts.sources_failed ?? 0} | ${c.counts.new_candidates ?? 0} | ${c.counts.documents_changed ?? 0} | ${c.counts.status_changes ?? 0} | ${c.counts.verification_decisions ?? 0} | ${c.counts.awaiting_review ?? 0} |`), '',
    '## Run statistics',
    `- Jurisdictions: ${s.countries?.done ?? 0} done, ${s.countries?.failed ?? 0} failed, of ${s.countries?.total ?? cs.length}`,
    `- Sources checked: ${t.sources_checked ?? 0}; failed: ${t.sources_failed ?? 0}; blocked by robots.txt: ${t.sources_inaccessible ?? 0}`,
    `- Documents: ${t.documents_new ?? 0} new, ${t.documents_changed ?? 0} changed, ${t.documents_in_processing ?? 0} still in processing when their country finished`,
    `- Candidates: ${t.new_candidates ?? 0} new, ${t.proposed_updates ?? 0} proposed updates; published by the existing automatic rule: ${t.published_by_automatic_rule ?? 0}`,
    `- Awaiting review now: ${s.awaiting_review ?? 0}; published records now: ${s.published_records ?? 0}`,
    `- Queue jobs of this run that failed: ${s.failed_jobs ?? 0}`,
    `- AI use during the run window: ${s.ai?.calls ?? 0} call(s), ${s.ai?.failed ?? 0} failed, ${s.ai?.input_tokens ?? 0} input and ${s.ai?.output_tokens ?? 0} output tokens, recorded cost USD ${(s.ai?.cost_usd ?? 0).toFixed(4)}${s.ai?.unpriced_calls ? ` (${s.ai.unpriced_calls} call(s) of models without a configured price are not in this sum)` : ''}`, '',
    '## This file', ...coverLines(internal).filter(([k]) => ['Dataset version', 'Extracted (UTC)', 'Methodology version', 'Licence', 'How to cite'].includes(k)).map(([k, v]) => `- ${k}: ${v}`), '',
  ].join('\n');
}

/**
 * Write the files of a run into the archive (replacing earlier files of the same run; each write raises the revision in
 * the dataset version). `parts` limits what is regenerated: the report, the workbooks and CSVs, or everything.
 */
export async function generateArchive(db: Db, runId: string, o: { by: string; parts?: 'all' | 'report' | 'workbook'; now?: Date; storageDir?: string }): Promise<{ files: ArchiveRow[]; datasetVersion: string }> {
  const run = await getRun(db, runId);
  if (!run) throw Object.assign(new Error('monthly run not found'), { code: 'not_found' });
  const root = o.storageDir ? storageRoot({ HUB_STORAGE_DIR: o.storageDir } as NodeJS.ProcessEnv) : storageRoot();
  const parts = o.parts ?? 'all';
  const revision = Number(run.stats.archive_revision ?? 0) + 1;
  const datasetVersion = `${run.period}-r${revision}`;
  const ref: RunRef = { id: run.id, period: run.period, label: run.label, started_at: run.started_at, finished_at: run.finished_at };
  const now = o.now ?? new Date();
  const internal = await buildDataset(db, { scope: 'internal', run: ref, datasetVersion, now });
  const pub = await buildDataset(db, { scope: 'public', run: ref, datasetVersion, now });
  const files: ArchiveRow[] = [];
  const base = { by: o.by, runId: run.id, period: run.period, datasetVersion };
  const put = async (d: Dataset | null, kind: ArchiveRow['kind'], filename: string, title: string, data: Buffer | string, internalFile: boolean, records?: number) =>
    files.push(await storeFile(db, { ...base, relDir: `archive/${run.period}/${internalFile ? 'internal' : 'public'}`, filename, kind, title, data, internal: internalFile, records: records ?? d?.counts.records ?? null, coverage: d ? { ...d.coverage } : {} }, root));
  if (parts !== 'report') {
    await put(internal, 'workbook', `aipolicy-hub-${run.period}-internal.xlsx`, `Hub workbook ${run.period}, internal (includes candidates awaiting verification)`, await workbookBuffer(internal), true);
    await put(pub, 'workbook', `aipolicy-hub-${run.period}-public.xlsx`, `Hub workbook ${run.period}, public (published records only)`, await workbookBuffer(pub), false);
    for (const f of csvFiles(internal)) await put(internal, 'csv', `aipolicy-hub-${run.period}-internal-${f.table}.csv`, `${f.sheet} ${run.period}, internal (CSV)`, f.data, true, f.rows);
    for (const f of csvFiles(pub)) await put(pub, 'csv', `aipolicy-hub-${run.period}-public-${f.table}.csv`, `${f.sheet} ${run.period}, public (CSV)`, f.data, false, f.rows);
  }
  run.stats = { ...run.stats, archive_revision: revision, dataset_version: datasetVersion, coverage: { public: pub.coverage, internal: internal.coverage }, counts: { public: pub.counts, internal: internal.counts },
    // id → content hash of every row of the internal dataset: what "compare two monthly versions" compares.
    ...(parts !== 'report' || !run.stats.snapshot ? { snapshot: internal.snapshot } : {}) };
  if (parts !== 'workbook') {
    await put(internal, 'monthly_report', `monthly-report-${run.period}.md`, `Monthly monitoring report ${run.period}`, monthlyReport(run, internal, pub), true);
    const { snapshot: _snapshot, ...stats } = run.stats;
    await put(internal, 'run_log', `run-log-${run.period}.json`, `Run log ${run.period}`, JSON.stringify({ run: { id: run.id, period: run.period, label: run.label, status: run.status, scope: run.scope, requested_by: run.requested_by,
      started_at: run.started_at, finished_at: run.finished_at, engine: MONTHLY_ENGINE }, stats, countries: run.progress.countries, log: run.progress.log }, null, 2), true);
  }
  await registerOriginals(db, o.by, undefined, root);
  run.stats.archive = files.map((f) => ({ id: f.id, kind: f.kind, filename: f.filename, bytes: f.bytes, sha256: f.sha256, internal: f.internal }));
  await db.query(`UPDATE intel_verification_runs SET stats = $2::jsonb WHERE id = $1`, [run.id, JSON.stringify(run.stats)]);
  return { files, datasetVersion };
}

async function finalise(db: Db, deps: MonthlyDeps, run: MonthlyRun, now: Date) {
  run.stats = await runStats(db, run, now);
  const { total, failed } = run.stats.countries;
  let status = failed === 0 ? 'completed' : failed >= total ? 'failed' : 'partial';
  run.progress.stage = 'done';
  note(run.progress, now, failed ? 'warn' : 'info', `All jurisdictions finished: ${total - failed} done, ${failed} failed`);
  const error = failed ? `${failed} of ${total} jurisdiction(s) failed: ${run.stats.failures.countries.map((f: any) => f.code).join(', ')}`.slice(0, 500) : null;
  // Finish the run first (so the files carry its final state and end time), then write the archive.
  const done = await db.query(`UPDATE intel_verification_runs SET status = $2, error = $3, finished_at = now(), progress = $4::jsonb, stats = $5::jsonb WHERE id = $1 AND status = 'running' RETURNING id`,
    [run.id, status, error, JSON.stringify(run.progress), JSON.stringify(run.stats)]);
  if (!done.rows.length) return 'interrupted';   // paused or cancelled while this tick worked
  try {
    const a = await generateArchive(db, run.id, { by: tag(run.period), storageDir: deps.storageDir, now });
    await db.query(`UPDATE intel_verification_runs SET progress = jsonb_set(progress, '{log}', progress->'log' || $2::jsonb) WHERE id = $1`,
      [run.id, JSON.stringify([{ at: now.toISOString(), level: 'info', message: `Archive written: ${a.files.length} file(s), dataset version ${a.datasetVersion}` }])]);
  } catch (e) {
    // The monitoring itself is finished; only the files are missing. Recorded, and they can be generated again from the admin panel.
    const msg = `the archive could not be written: ${(e as Error).message}`.slice(0, 400);
    if (status === 'completed') status = 'partial';
    await db.query(`UPDATE intel_verification_runs SET status = $2, error = coalesce(error || '; ', '') || $3, stats = jsonb_set(stats, '{failures,archive}', to_jsonb($3::text)) WHERE id = $1`, [run.id, status, msg]);
    log('error', 'hub monthly: archive step failed', { component: 'hub-monthly', period: run.period, detail: redact(msg, 200) });
  }
  return status;
}

// ---------------------------------------------------------------- the tick
/**
 * Advance every running monthly run by one step. Safe to call as often as you like: it only looks at the queue and the
 * run row. Call it under the "hub-monthly" job lock (worker.ts does; administrators' actions use withMonthlyLock).
 */
export async function tickMonthly(db: Db, deps: MonthlyDeps): Promise<{ runs: { id: string; period: string; status: string; running: number; queued: number; done: number; failed: number }[] }> {
  const now = nowOf(deps);
  const s = await monthlySettings(db);
  const runs = (await db.query<MonthlyRun>(`SELECT ${COLS} FROM intel_verification_runs WHERE kind = 'monthly' AND status IN ('running','queued') ORDER BY created_at`)).rows;
  const out = [];
  for (const run of runs) {
    if (run.status === 'queued') { await db.query(`UPDATE intel_verification_runs SET status = 'running', started_at = coalesce(started_at, now()) WHERE id = $1 AND status = 'queued'`, [run.id]); run.status = 'running'; }
    const p = run.progress;
    let status = run.status;
    if (p.stage === 'countries') {
      for (const code of p.order) {
        const c = p.countries[code]!;
        if (c.state !== 'running') continue;
        try { await advanceCountry(db, deps, run, code, s, now); }
        catch (e) { Object.assign(c, { state: 'failed', error: (e as Error).message.slice(0, 500), finished_at: now.toISOString() }); note(p, now, 'error', `${code}: ${(e as Error).message}`); }
      }
      let free = s.concurrency - p.order.filter((code) => p.countries[code]!.state === 'running').length;
      for (const code of p.order) {
        if (free <= 0) break;
        const c = p.countries[code]!;
        if (c.state !== 'queued') continue;
        try { await beginCountry(db, run, code, now); }
        catch (e) { Object.assign(c, { state: 'failed', error: (e as Error).message.slice(0, 500), finished_at: now.toISOString() }); note(p, now, 'error', `${code}: ${(e as Error).message}`); }
        free--;
      }
      if (p.order.every((code) => ['done', 'failed'].includes(p.countries[code]!.state))) p.stage = 'finalising';
      await save(db, run);
    }
    if (p.stage === 'finalising') status = await finalise(db, deps, run, now);
    const count = (st: CountryState) => p.order.filter((code) => p.countries[code]!.state === st).length;
    out.push({ id: run.id, period: run.period, status, running: count('running'), queued: count('queued'), done: count('done'), failed: count('failed') });
  }
  return { runs: out };
}

/** The scheduled job: start the run the schedule asks for (once), then advance whatever is running. */
export async function monthlyJob(db: Db, deps: MonthlyDeps, o: { force?: boolean; by?: string; /** false: start no scheduled run (collectors only through the monthly update); running runs are still advanced */ schedule?: boolean } = {}) {
  const now = nowOf(deps);
  const s = await monthlySettings(db);
  // By hand (npm run job -- hub-monthly): start the run for the previous month if it does not exist, whatever the schedule says.
  const period = o.force ? previousPeriod(now) : o.schedule === false ? null : scheduledPeriod(now, s);
  let started: string | null = null;
  if (period && !(await runForPeriod(db, period))) {
    const r = await startMonthlyRun(db, deps, { period, by: o.by ?? (o.force ? 'manual (command line)' : 'scheduler') });
    if (r.created) started = r.run.period;
  }
  return { started, ...(await tickMonthly(db, deps)) };
}

// ---------------------------------------------------------------- administrators' actions
/** Changes to a run's progress happen under the same lock as the tick, so the two never overwrite each other. */
export const withMonthlyLock = <T>(db: Db, fn: () => Promise<T>) => withJobLock(db, MONTHLY_JOB, 15, fn);
const refuse = (code: string, message: string) => Object.assign(new Error(message), { code });

export async function pauseRun(db: Db, id: string) {
  const r = await db.query(`UPDATE intel_verification_runs SET status = 'paused' WHERE id = $1 AND kind = 'monthly' AND status IN ('running','queued') RETURNING id`, [id]);
  if (!r.rows.length) throw refuse('conflict', 'only a running monthly run can be paused');
  await db.query(`UPDATE intel_jobs SET status = 'paused' WHERE requested_by = (SELECT 'monthly ' || period FROM intel_verification_runs WHERE id = $1) AND status = 'queued'`, [id]);
}
export async function resumeRun(db: Db, id: string) {
  const r = await db.query(`UPDATE intel_verification_runs SET status = 'running' WHERE id = $1 AND kind = 'monthly' AND status = 'paused' RETURNING id`, [id]);
  if (!r.rows.length) throw refuse('conflict', 'only a paused monthly run can be resumed');
  await db.query(`UPDATE intel_jobs SET status = 'queued', run_after = now() WHERE requested_by = (SELECT 'monthly ' || period FROM intel_verification_runs WHERE id = $1) AND status = 'paused'`, [id]);
}
/** Cancel: the run stops and its queued jobs are cancelled. The month's slot stays taken (the run is the audit record); failed or selected countries can still be run again. */
export async function cancelRun(db: Db, id: string) {
  const r = await db.query(`UPDATE intel_verification_runs SET status = 'cancelled', finished_at = now(), error = 'cancelled by an administrator' WHERE id = $1 AND kind = 'monthly' AND status IN ('running','queued','paused') RETURNING id`, [id]);
  if (!r.rows.length) throw refuse('conflict', 'this monthly run is not running');
  await db.query(`UPDATE intel_jobs SET status = 'cancelled', finished_at = now() WHERE requested_by = (SELECT 'monthly ' || period FROM intel_verification_runs WHERE id = $1) AND status IN ('queued','paused')`, [id]);
}
/** Put countries back in the queue of their run and set the run running again. Finished countries not named are left as they are. */
async function requeue(db: Db, id: string, pick: (code: string, c: CountryProgress) => boolean, why: string, by: string, add: string[] = []) {
  const run = await getRun(db, id);
  if (!run) throw refuse('not_found', 'monthly run not found');
  if (run.status === 'paused') throw refuse('conflict', 'resume the run first');
  const known = new Set((await db.query<{ code: string }>(`SELECT code FROM countries`)).rows.map((r) => r.code));
  for (const code of add) {
    if (!known.has(code)) throw refuse('invalid', `unknown country code: ${code}`);
    if (!run.progress.countries[code]) { run.progress.countries[code] = blank(); run.progress.order.push(code); }
  }
  // A run that was cancelled left countries half-way: they count as failed ("retry failed" then takes up the rest), never as running.
  if (TERMINAL_RUN.has(run.status)) for (const c of Object.values(run.progress.countries)) if (c.state === 'running' || c.state === 'queued') Object.assign(c, { state: 'failed', error: c.error ?? `not finished: the run was ${run.status}` });
  const codes = run.progress.order.filter((code) => run.progress.countries[code]!.state !== 'running' && pick(code, run.progress.countries[code]!));
  if (!codes.length) return { run, countries: [] as string[] };
  for (const code of codes) { const c = run.progress.countries[code]!; run.progress.countries[code] = { ...blank(), attempts: c.attempts }; }
  run.progress.stage = 'countries';
  note(run.progress, new Date(), 'info', `${why} by ${by}: ${codes.join(', ')}`);
  await db.query(`UPDATE intel_verification_runs SET status = 'running', finished_at = NULL, error = NULL, progress = $2::jsonb WHERE id = $1`, [run.id, JSON.stringify(run.progress)]);
  return { run, countries: codes };
}
export const retryFailed = (db: Db, id: string, by: string) => requeue(db, id, (_code, c) => c.state === 'failed', 'Retry of failed jurisdictions', by);
export function recheckCountries(db: Db, id: string, countries: string[], by: string) {
  const want = [...new Set(countries.map((c) => c.toUpperCase()))];
  return requeue(db, id, (code) => want.includes(code), 'Recheck of selected jurisdictions', by, want);
}

/** Added, changed and removed rows between the snapshots of two runs (record id + content hash; no file is parsed). */
export function compareSnapshots(a: Record<string, string> | undefined, b: Record<string, string> | undefined) {
  const A = a ?? {}, B = b ?? {};
  const added = Object.keys(B).filter((k) => !(k in A)), removed = Object.keys(A).filter((k) => !(k in B)), changed = Object.keys(B).filter((k) => k in A && A[k] !== B[k]);
  return { added, changed, removed, unchanged: Object.keys(B).length - added.length - changed.length, a_total: Object.keys(A).length, b_total: Object.keys(B).length };
}

// ---------------------------------------------------------------- command line
// npm run hub:monthly -- status | start [YYYY-MM] [--countries=AL,XK] | tick | drive [minutes] [YYYY-MM] [--countries=…] [--sync-sources]
//   drive: for a trial on one machine: ticks the run and works the Hub queue in this process until the run finishes.
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const { createAi } = await import('../ai/llm.js');
  const { runQueue } = await import('./runner.js');
  const cfg = loadConfig();
  const db = await openDb(cfg.databaseUrl);
  await migrate(db);
  const ai = createAi(cfg.ai, db);
  const deps: MonthlyDeps = { ai };
  const [cmd = 'status', ...rest] = process.argv.slice(2);
  const period = rest.find((a) => /^\d{4}-\d{2}$/.test(a));
  const countries = rest.find((a) => a.startsWith('--countries='))?.slice(12).split(',').map((x) => x.trim()).filter(Boolean);
  const brief = (r: MonthlyRun | null) => (r ? { id: r.id, period: r.period, status: r.status, stage: r.progress.stage, countries: Object.fromEntries(r.progress.order.map((c) => [c, `${r.progress.countries[c]!.state}${r.progress.countries[c]!.stage ? `/${r.progress.countries[c]!.stage}` : ''}`])) } : null);
  if (cmd === 'start' || cmd === 'drive') {
    if (rest.includes('--sync-sources')) {   // on a fresh database: load the source registry first (the worker's hub-schedule job does this in production)
      const { syncHubSources } = await import('./sources.js');
      const { syncSearchSources } = await import('./discovery.js');
      await syncHubSources(db);
      console.log(`sources synced: ${await syncSearchSources(db)} country searches`);
    }
    const r = await startMonthlyRun(db, deps, { period, countries, by: 'manual (command line)' });
    console.log(r.created ? 'started' : 'already exists', JSON.stringify(brief(r.run)));
    if (cmd === 'drive') {
      const minutes = Number(rest.find((a) => /^\d+$/.test(a)) ?? 60), until = Date.now() + minutes * 60_000;
      const types = ['crawl_source', 'process_document', 'discover', 'discover_sources', 'recheck', 'embed'] as const;
      let last = '';
      while (Date.now() < until) {
        const t = await tickMonthly(db, deps);
        const q = await runQueue(db, ai, fetch, { minutes: 1, maxJobs: 25, types: [...types] });
        const cur = await getRun(db, r.run.id);
        const line = JSON.stringify({ ...brief(cur), queue: q });
        if (line !== last) { console.log(new Date().toISOString(), line); last = line; }
        if (!t.runs.length && cur && cur.status !== 'running') break;
        if (!q.jobs) await new Promise((res) => setTimeout(res, 3000));
      }
    }
  } else if (cmd === 'tick') console.log(JSON.stringify(await withMonthlyLock(db, () => tickMonthly(db, deps))));
  else {
    const s = await monthlySettings(db);
    const runs = (await db.query<MonthlyRun>(`SELECT ${COLS} FROM intel_verification_runs WHERE kind = 'monthly' ORDER BY period DESC LIMIT 6`)).rows;
    console.log(JSON.stringify({ settings: s, next: nextScheduled(new Date(), s)?.toISOString() ?? null, runs: runs.map(brief) }, null, 2));
  }
  await db.close();
  process.exit(0);
}
