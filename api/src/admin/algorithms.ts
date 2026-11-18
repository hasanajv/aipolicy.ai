// Admin API for the Global Algorithm Register (/admin/api/intel/register): status and "run the refresh now".
// Area "hub" (the mount point is behind requireArea('hub')). The refresh itself is never run in the web request: it
// is queued (algo_runs) and the worker carries it out (worker.ts job "register-monthly").
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import type { AdminEnv } from './auth.js';
import { audit } from './auth.js';
import { monthlySettings, nextScheduled } from '../intel/monthly.js';
import { REGISTER_JOB, queueRefresh, type RunRow } from '../algorithms/refresh.js';
import { currentSnapshot } from '../algorithms/store.js';
import { automaticSourceIds } from '../algorithms/adapters/index.js';
import { kindLabel } from '../algorithms/constants.js';
import { recordVersion } from '../modules/publishing/versions.js';

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
const RUN = `id::int AS id, period, trigger, status, only_sources, snapshot, requested_by, requested_at, started_at, finished_at, stats, sources, log, error`;
const shape = (r: RunRow, full = false) => ({ id: r.id, period: r.period, trigger: r.trigger, status: r.status, only_sources: r.only_sources, snapshot: r.snapshot, requested_by: r.requested_by, requested_at: iso(r.requested_at),
  started_at: iso(r.started_at), finished_at: iso(r.finished_at), stats: r.stats ?? {}, error: r.error, sources: r.sources ?? [], log: (r.log ?? []).slice(full ? -300 : -40) });

export function algorithmsAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();

  app.get('/', async (c) => {
    const snap = await currentSnapshot(db);
    const settings = await monthlySettings(db);
    const counts = (await db.query<any>(`SELECT count(*) FILTER (WHERE withdrawn_at IS NULL AND hidden_at IS NULL)::int AS systems, count(*) FILTER (WHERE hidden_at IS NOT NULL)::int AS hidden, count(*) FILTER (WHERE withdrawn_at IS NOT NULL)::int AS withdrawn,
      count(DISTINCT jurisdiction) FILTER (WHERE withdrawn_at IS NULL)::int AS countries, count(*) FILTER (WHERE withdrawn_at IS NULL AND kind = 'official_register')::int AS official_entries FROM algo_systems`)).rows[0];
    const sources = (await db.query<any>(`SELECT src.id, src.name, src.jurisdiction, src.kind, src.refresh_mode, src.automation_feasibility, src.last_refreshed, src.last_refresh_status, src.last_refresh_error,
        src.last_refresh_snapshot, src.last_refresh_stats, src.entries_in_source, src.refresh_enabled, x.n
      FROM algo_sources src LEFT JOIN (SELECT source_id, count(*) FILTER (WHERE withdrawn_at IS NULL)::int AS n FROM algo_systems GROUP BY 1) x ON x.source_id = src.id
      WHERE src.ingested ORDER BY (src.refresh_mode = 'automatic') DESC, x.n DESC NULLS LAST, src.id`)).rows;
    const runs = (await db.query<RunRow>(`SELECT ${RUN} FROM algo_runs ORDER BY id DESC LIMIT 12`)).rows;
    const snapshots = (await db.query<any>(`SELECT id, kind, data_as_of, imported_at, stats FROM algo_snapshots ORDER BY imported_at DESC, id DESC LIMIT 12`)).rows;
    const worker = (await db.query<any>(`SELECT max(started_at) AS at, max(started_at) FILTER (WHERE ok) AS ok_at FROM job_runs WHERE job = $1`, [REGISTER_JOB])).rows[0];
    const paused = ((await db.query<{ value: string[] }>(`SELECT value FROM settings WHERE key = 'jobs.paused'`)).rows[0]?.value ?? []).includes(REGISTER_JOB);
    const auto = sources.filter((s) => s.refresh_mode === 'automatic'), manual = sources.filter((s) => s.refresh_mode === 'manual');
    const rowsOf = (xs: any[]) => xs.reduce((n, s) => n + (s.n ?? 0), 0);
    return c.json({
      imported: !!snap,
      snapshot: snap ? { id: snap.id, kind: snap.kind, data_as_of: iso(snap.data_as_of), imported_at: iso(snap.imported_at), stats: snap.stats ?? {} } : null,
      counts: { ...counts, sources: sources.length, automatic_sources: auto.length, automatic_rows: rowsOf(auto), manual_sources: manual.length, manual_rows: rowsOf(manual) },
      schedule: { enabled: settings.enabled, day: settings.day, hour_utc: settings.hour, next_scheduled: iso(nextScheduled(new Date(), settings)),
        note: 'Same day and hour as the Intelligence Hub monthly run (its schedule settings). The refresh is run by the worker service; no AI is used.' },
      worker: { last_tick: iso(worker?.at), last_ok_tick: iso(worker?.ok_at), job_paused: paused },
      current: runs.find((r) => r.status === 'queued' || r.status === 'running') ? shape(runs.find((r) => r.status === 'queued' || r.status === 'running')!, true) : null,
      last_run: runs.find((r) => !['queued', 'running'].includes(r.status)) ? shape(runs.find((r) => !['queued', 'running'].includes(r.status))!, true) : null,
      runs: runs.map((r) => { const { log: _l, sources: _s, ...rest } = shape(r); return rest; }),
      snapshots: snapshots.map((s) => ({ id: s.id, kind: s.kind, data_as_of: iso(s.data_as_of), imported_at: iso(s.imported_at), stats: s.stats ?? {} })),
      sources: sources.map((s) => ({ id: s.id, name: s.name, country: s.jurisdiction, kind: s.kind, kind_label: kindLabel(s.kind), mode: s.refresh_mode, automation_feasibility: s.automation_feasibility, rows: s.n ?? 0,
        entries_in_source: s.entries_in_source, refresh_enabled: s.refresh_enabled, last_refreshed: iso(s.last_refreshed), status: s.last_refresh_status, error: s.last_refresh_error, snapshot: s.last_refresh_snapshot, last: s.last_refresh_stats ?? {} })),
    });
  });

  app.get('/runs/:id', async (c) => {
    if (!/^\d{1,12}$/.test(c.req.param('id'))) return c.json({ error: 'not_found' }, 404);
    const r = (await db.query<RunRow>(`SELECT ${RUN} FROM algo_runs WHERE id = $1`, [Number(c.req.param('id'))])).rows[0];
    if (!r) return c.json({ error: 'not_found' }, 404);
    // M4.5: the run's per-source queue jobs (one download each), as the automation centre shows them.
    const jobs = (await db.query<any>(`SELECT f.adapter, f.source_ids, f.status AS download, f.error, f.attempts, f.fetched_at, jsonb_array_length(f.documents)::int AS documents,
        j.id::int AS job_id, j.status AS job_status, j.attempts AS job_attempts, j.dead_at IS NOT NULL AS dead, j.last_error_class
      FROM algo_refresh_fetches f LEFT JOIN intel_jobs j ON j.id = f.job_id WHERE f.run_id = $1 ORDER BY f.run_key DESC, f.position`, [r.id])).rows;
    return c.json({ ...shape(r, true), jobs: jobs.map((j) => ({ ...j, fetched_at: j.fetched_at ? new Date(j.fetched_at).toISOString() : null })) });
  });

  // "Run refresh now": queued for the worker, never run here.
  app.post('/refresh', async (c) => {
    const b = z.object({ sources: z.array(z.string().regex(/^[a-z0-9-]{2,60}$/)).max(60).optional() }).strict().safeParse((await c.req.json().catch(() => null)) ?? {});
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    if (!(await currentSnapshot(db))) return c.json({ error: 'not_imported', message: 'The register has not been imported on this server yet.' }, 409);
    const known = new Set(automaticSourceIds());
    const unknown = (b.data.sources ?? []).filter((s) => !known.has(s));
    if (unknown.length) return c.json({ error: 'invalid', message: `No automatic download for: ${unknown.join(', ')}` }, 400);
    const r = await queueRefresh(db, { by: c.get('staff').name, trigger: 'manual', sources: b.data.sources ?? null });
    if (r.created) await audit(deps, c.get('staff'), 'queued a refresh of the Global Algorithm Register', String(r.run.id), { sources: b.data.sources ?? 'all automatic sources' });
    return c.json({ created: r.created, run: shape(r.run) }, r.created ? 201 : 200);
  });

  // ---------------------------------------------------------------- administration of entries and sources
  // Hide an entry from the public site (for example after a complaint): it leaves every public endpoint and export, the
  // monthly refresh never brings it back, and every hide and unhide is recorded with who, when and why.
  const SYS = /^AR-[0-9A-F]{6,16}$/;
  const dropWorkbook = async () => { const snap = await currentSnapshot(db); if (snap) await db.query(`DELETE FROM algo_files WHERE kind = 'workbook' AND snapshot = $1`, [snap.id]); };   // rebuilt on the next download, without the hidden entry
  app.get('/systems', async (c) => {
    const q = c.req.query();
    const where: string[] = ['true'], params: unknown[] = [];
    const p = (v: unknown) => { params.push(v); return `$${params.length}`; };
    if (q.hidden === '1') where.push('s.hidden_at IS NOT NULL');
    if (q.noted === '1') where.push('s.internal_note IS NOT NULL');
    if (q.country && /^[A-Za-z]{2}$/.test(q.country)) where.push(`s.jurisdiction = ${p(q.country.toUpperCase())}`);
    if (q.source && /^[a-z0-9-]{2,60}$/.test(q.source)) where.push(`s.source_id = ${p(q.source)}`);
    const text = q.q?.trim().slice(0, 120);
    if (text) { const like = p(`%${text.replace(/[%_\\]/g, (m) => '\\' + m)}%`); where.push(`(aip_fold(s.name_original) ILIKE aip_fold(${like}) OR aip_fold(s.name_en) ILIKE aip_fold(${like}) OR aip_fold(s.public_body) ILIKE aip_fold(${like}) OR s.id = upper(${p(text)}))`); }
    const page = Math.max(1, Math.min(10_000, Number(q.page) || 1)), size = 25;
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM algo_systems s WHERE ${where.join(' AND ')}`, params)).rows[0]!.n;
    const rows = (await db.query<any>(`SELECT s.id, s.name_original, s.name_en, s.public_body, s.jurisdiction, s.source_id, src.name AS source_name, s.status, s.withdrawn_at, s.hidden_at, s.hidden_by, s.hidden_reason, s.internal_note
      FROM algo_systems s JOIN algo_sources src ON src.id = s.source_id WHERE ${where.join(' AND ')} ORDER BY (s.hidden_at IS NOT NULL) DESC, s.jurisdiction, lower(s.name_original), s.id LIMIT ${size} OFFSET ${(page - 1) * size}`, params)).rows;
    const hidden = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM algo_systems WHERE hidden_at IS NOT NULL`)).rows[0]!.n;
    return c.json({ total, page, pageSize: size, hidden, items: rows.map((r) => ({ id: r.id, name: r.name_original, name_en: r.name_en, public_body: r.public_body, country: r.jurisdiction, source_id: r.source_id, source_name: r.source_name,
      status: r.status, withdrawn_at: iso(r.withdrawn_at), hidden: !!r.hidden_at, hidden_at: iso(r.hidden_at), hidden_by: r.hidden_by, hidden_reason: r.hidden_reason, internal_note: r.internal_note })) });
  });
  app.get('/systems/:id', async (c) => {
    const id = c.req.param('id').toUpperCase();
    const r = SYS.test(id) ? (await db.query<any>(`SELECT s.id, s.name_original, s.name_en, s.public_body, s.jurisdiction, s.source_id, src.name AS source_name, s.entry_url, s.status, s.description_original, s.first_seen, s.last_seen, s.withdrawn_at,
      s.hidden_at, s.hidden_by, s.hidden_reason, s.internal_note FROM algo_systems s JOIN algo_sources src ON src.id = s.source_id WHERE s.id = $1`, [id])).rows[0] : null;
    if (!r) return c.json({ error: 'not_found' }, 404);
    const log = (await db.query<any>(`SELECT at, actor, action, note FROM algo_admin_log WHERE system_id = $1 ORDER BY id DESC LIMIT 100`, [id])).rows;
    return c.json({ id: r.id, name: r.name_original, name_en: r.name_en, public_body: r.public_body, country: r.jurisdiction, source_id: r.source_id, source_name: r.source_name, entry_url: r.entry_url, status: r.status,
      description: r.description_original ? String(r.description_original).slice(0, 1200) : null, first_seen: r.first_seen, last_seen: r.last_seen, withdrawn_at: iso(r.withdrawn_at), hidden: !!r.hidden_at, hidden_at: iso(r.hidden_at),
      hidden_by: r.hidden_by, hidden_reason: r.hidden_reason, internal_note: r.internal_note, log: log.map((l) => ({ ...l, at: iso(l.at) })) });
  });
  app.post('/systems/:id/hide', async (c) => {
    const b = z.object({ reason: z.string().trim().min(5).max(1500) }).strict().safeParse(await c.req.json().catch(() => null));
    if (!b.success) return c.json({ error: 'reason_required', message: 'Say why the entry is hidden (at least a few words).' }, 400);
    const id = c.req.param('id').toUpperCase(), s = c.get('staff');
    const r = SYS.test(id) ? (await db.query<any>(`UPDATE algo_systems SET hidden_at = now(), hidden_by = $2, hidden_reason = $3 WHERE id = $1 AND hidden_at IS NULL RETURNING id, name_original`, [id, s.name, b.data.reason])).rows[0] : null;
    if (!r) return c.json({ error: (await db.query(`SELECT 1 FROM algo_systems WHERE id = $1`, [id])).rows.length ? 'already_hidden' : 'not_found' }, (await db.query(`SELECT 1 FROM algo_systems WHERE id = $1`, [id])).rows.length ? 409 : 404);
    await db.query(`INSERT INTO algo_admin_log (system_id, actor, action, note) VALUES ($1,$2,'hidden',$3)`, [id, s.name, b.data.reason]);
    await recordVersion(db, 'algo_systems', id, { by: s.name, reason: b.data.reason, origin: 'admin.register' });   // M1.11
    await dropWorkbook();
    await audit(deps, s, 'hid an entry of the Global Algorithm Register from the public site', id, { name: r.name_original, reason: b.data.reason });
    return c.json({ ok: true, hidden: true });
  });
  app.post('/systems/:id/unhide', async (c) => {
    const b = z.object({ reason: z.string().trim().max(1500).optional() }).strict().safeParse((await c.req.json().catch(() => null)) ?? {});
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const id = c.req.param('id').toUpperCase(), s = c.get('staff');
    const r = SYS.test(id) ? (await db.query<any>(`UPDATE algo_systems SET hidden_at = NULL, hidden_by = NULL, hidden_reason = NULL WHERE id = $1 AND hidden_at IS NOT NULL RETURNING id, name_original`, [id])).rows[0] : null;
    if (!r) return c.json({ error: 'not_found' }, 404);
    await db.query(`INSERT INTO algo_admin_log (system_id, actor, action, note) VALUES ($1,$2,'unhidden',$3)`, [id, s.name, b.data.reason ?? null]);
    await recordVersion(db, 'algo_systems', id, { by: s.name, reason: b.data.reason ?? 'Unhidden', origin: 'admin.register' });   // M1.11
    await dropWorkbook();
    await audit(deps, s, 'made a hidden entry of the Global Algorithm Register public again', id, { name: r.name_original });
    return c.json({ ok: true, hidden: false });
  });
  app.put('/systems/:id/note', async (c) => {
    const b = z.object({ note: z.string().trim().max(4000).nullable() }).strict().safeParse(await c.req.json().catch(() => null));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const id = c.req.param('id').toUpperCase(), s = c.get('staff');
    const r = SYS.test(id) ? (await db.query<any>(`UPDATE algo_systems SET internal_note = $2 WHERE id = $1 RETURNING id`, [id, b.data.note || null])).rows[0] : null;
    if (!r) return c.json({ error: 'not_found' }, 404);
    await db.query(`INSERT INTO algo_admin_log (system_id, actor, action, note) VALUES ($1,$2,'note',$3)`, [id, s.name, b.data.note || '(note removed)']);
    await recordVersion(db, 'algo_systems', id, { by: s.name, reason: 'Internal note changed', origin: 'admin.register' });   // M1.11
    await audit(deps, s, 'changed the internal note of an entry of the Global Algorithm Register', id);
    return c.json({ ok: true });
  });
  /** Switch a source's automatic monthly refresh off or on. Off: its rows are carried forward as they are. */
  app.put('/sources/:id', async (c) => {
    const b = z.object({ refresh_enabled: z.boolean() }).strict().safeParse(await c.req.json().catch(() => null));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const r = (await db.query<any>(`UPDATE algo_sources SET refresh_enabled = $2, updated_at = now() WHERE id = $1 AND refresh_mode = 'automatic' RETURNING id, name`, [c.req.param('id'), b.data.refresh_enabled])).rows[0];
    if (!r) return c.json({ error: 'not_found', message: 'Only a source with an automatic download can be switched.' }, 404);
    await db.query(`INSERT INTO algo_admin_log (source_id, actor, action) VALUES ($1,$2,$3)`, [r.id, c.get('staff').name, b.data.refresh_enabled ? 'source_refresh_on' : 'source_refresh_off']);
    await audit(deps, c.get('staff'), b.data.refresh_enabled ? 'switched on the automatic refresh of a register source' : 'switched off the automatic refresh of a register source', r.name);
    return c.json({ ok: true });
  });
  /** What one run changed: new, changed and withdrawn systems (hidden entries included here, marked). */
  app.get('/runs/:id/changes', async (c) => {
    if (!/^\d{1,12}$/.test(c.req.param('id'))) return c.json({ error: 'not_found' }, 404);
    const run = (await db.query<any>(`SELECT snapshot FROM algo_runs WHERE id = $1`, [Number(c.req.param('id'))])).rows[0];
    if (!run) return c.json({ error: 'not_found' }, 404);
    const type = ['new', 'changed', 'withdrawn'].includes(c.req.query('type') ?? '') ? c.req.query('type')! : null;
    const page = Math.max(1, Math.min(10_000, Number(c.req.query('page')) || 1)), size = 30;
    if (!run.snapshot) return c.json({ snapshot: null, total: 0, page, pageSize: size, counts: {}, items: [] });
    const counts = (await db.query<{ change: string; n: number }>(`SELECT change, count(*)::int AS n FROM algo_changes WHERE snapshot = $1 GROUP BY 1`, [run.snapshot])).rows;
    const rows = (await db.query<any>(`SELECT ch.change, ch.fields, s.id, s.name_original, s.public_body, s.jurisdiction, s.source_id, s.hidden_at FROM algo_changes ch JOIN algo_systems s ON s.id = ch.system_id
      WHERE ch.snapshot = $1 AND ($2::text IS NULL OR ch.change = $2) ORDER BY ch.id LIMIT ${size} OFFSET ${(page - 1) * size}`, [run.snapshot, type])).rows;
    return c.json({ snapshot: run.snapshot, total: counts.filter((x) => !type || x.change === type).reduce((n, x) => n + x.n, 0), page, pageSize: size, counts: Object.fromEntries(counts.map((x) => [x.change, x.n])),
      items: rows.map((r) => ({ id: r.id, name: r.name_original, public_body: r.public_body, country: r.jurisdiction, source_id: r.source_id, change: r.change, hidden: !!r.hidden_at,
        fields: (r.fields ?? []).slice(0, 12).map((f: any) => ({ field: f.field, from: f.from == null ? null : String(f.from).slice(0, 300), to: f.to == null ? null : String(f.to).slice(0, 300) })) })) });
  });

  return app;
}
