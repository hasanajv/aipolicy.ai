// The monthly refresh of the Global Algorithm Register. No AI: it downloads official files again and compares.
//
//   npm run register:refresh [-- --source <id>[,<id>]] [--dry-run]
//
// For every source that has an adapter (adapters/index.ts) the official file or API is retrieved again and mapped to
// the row schema; then, source by source:
//   new        an entry that was not in the register                        → inserted, change "new"
//   changed    an entry whose published fields differ                       → updated, change "changed" with old and new value
//   withdrawn  an entry of the register that the source no longer lists     → kept, marked withdrawn with the date
//   (an entry that comes back after being withdrawn is a "changed" row whose withdrawal date is cleared)
// A source that cannot be retrieved, or that suddenly returns far fewer rows than the register holds (a format
// change), or whose rows no longer match the entries the register holds (the source changed its ids), keeps last
// month's rows untouched; the failure is recorded on the source and in the run.
// Two sources publish a new list every year with the year in their ids (New York City, Connecticut): their adapters
// declare `rekeys`, and their entries are recognised by public body and name, so an entry keeps its register id.
// An entry that was hidden in the admin panel stays hidden even if its source gives it a new id: a new row with the
// same public body and name as a hidden row of the same source arrives hidden, and the run report lists it.
// Sources without an adapter are "manual": carried forward, their retrieval date unchanged and shown by the API.
// Every run that is not a dry run AND in which at least one source could be refreshed records a snapshot (a run in
// which every source failed records none, so the public "data as of" date does not move), archives the raw files it downloaded, the run log and the Excel
// export under the Hub storage volume (HUB_STORAGE_DIR/algorithm-register/<snapshot>/).
//
// The worker runs it on the Hub's monthly schedule (settings "intel.monthly"; worker.ts job "register-monthly"); the
// admin panel can queue a run. One failing source never fails the run; the register's run never touches the Hub's.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import type { Fetcher } from '../news/ingest.js';
import { monthlySettings, periodOf, openTrigger, type MonthlySettings } from '../intel/monthly.js';
import { withJobLock } from '../job-lock.js';
import { DIFF_FIELDS, kindOf } from './constants.js';
import { validateEntry, dedupeWithinSource, stableId, norm, type RegisterRow, type Problem } from './merge.js';
import { insertSystems, updateSystems, refreshDuplicateFlags } from './store.js';
import { createContext } from './http.js';
import { ADAPTERS } from './adapters/index.js';
import type { Adapter, RawFile } from './adapters/types.js';
import { ensureWorkbook, storeRegisterFile } from './workbook.js';
import { NetworkTracker } from '../net-health.js';
import { recordVersion } from '../modules/publishing/versions.js';

export const REGISTER_JOB = 'register-monthly';
/** A source that returns fewer than this share of the rows the register holds for it is treated as broken, not as a mass withdrawal. */
export const MIN_SHARE = 0.5;
/** The same share applies to the rows that are FOUND AGAIN (matched), for a source that holds at least this many live rows. */
export const MIN_MATCH_ROWS = 4;
/** Length of the job lock in minutes. A run that takes longer keeps it alive (job-lock.ts heartbeat). */
export const REGISTER_LOCK_MINUTES = 90;

export interface RefreshDeps { fetcher?: Fetcher; now?: () => Date; storageDir?: string; adapters?: Record<string, Adapter>; gapMs?: number }
export interface FieldDiff { field: string; from: string | null; to: string | null }
export interface SourceResult {
  source_id: string; status: 'ok' | 'failed'; error?: string; rows: number; in_register: number; unchanged: number; new: number; changed: number; withdrawn: number; restored: number;
  changed_fields: Record<string, number>; examples: { id: string; change: string; name: string; fields: FieldDiff[] }[]; problems: number;
  /** Entries of the register found again in the download (by id, or by body and name for a source that re-keys). */
  matched?: number;
  /** Entries recognised by public body and name because the source gave them a new id (re-keying sources only). */
  rekeyed?: number;
  /** New rows that arrived hidden because a hidden row of the same source has the same public body and name. */
  hidden_carried?: { id: string; from: string; name: string }[];
}
export interface RefreshResult {
  run_id: number | null; snapshot: string | null; dry_run: boolean; status: 'completed' | 'partial' | 'failed'; started_at: string; finished_at: string;
  totals: { sources: number; ok: number; failed: number; rows: number; new: number; changed: number; withdrawn: number; restored: number; carried_forward: number };
  sources: SourceResult[]; log: { at: string; level: 'info' | 'warn' | 'error'; message: string }[];
  /** Set when the run stopped because it could not reach a large share of the hosts (net-health.ts): "network: …". */
  network_error?: string | null;
}

const nowOf = (d: RefreshDeps) => (d.now ?? (() => new Date()))();
const nul = (v: unknown) => (v === undefined || v === '' ? null : (v as string | null));
const short = (v: string | null) => (v == null ? null : v.length > 2000 ? `${v.slice(0, 2000)} […]` : v);

const sameEntryKey = (r: { public_body?: string | null; name_original?: string | null }) => `${norm(r.public_body)}\u001f${norm(r.name_original)}`;
/**
 * Compare the rows an adapter returned for one source with the register. Pure: nothing is written.
 * `rekeys`: the source gives its entries new ids with every edition. An incoming row whose id is unknown is then
 * matched to the one entry of the register with the same normalised public body and name (when exactly one such entry
 * and one such row exist): it keeps the register id and is a "changed" row, not a withdrawal and a new system.
 */
export function diffSource(sourceId: string, incoming: Record<string, unknown>[], existing: any[], o: { rekeys?: boolean } = {}) {
  const problems: Problem[] = [];
  const valid = incoming.map((raw) => {
    const e = validateEntry({ ...raw, source_id: sourceId }, problems);
    // A field the adapter leaves undefined is "not read this time": the register's value stays.
    return e ? { e, keep: Object.keys(raw).length ? DIFF_FIELDS.filter((f) => raw[f] === undefined) : [] } : null;
  }).filter((x): x is NonNullable<typeof x> => !!x);
  const byKey = new Map(valid.map((x) => [x.e.source_record_id, x]));
  const { kept } = dedupeWithinSource(valid.map((x) => x.e));
  const have = new Map<string, any>(existing.map((r) => [r.id, r]));
  const inserts: RegisterRow[] = [], updates: RegisterRow[] = [], touched: string[] = [];
  const changes: { system_id: string; change: 'new' | 'changed' | 'withdrawn'; fields: FieldDiff[]; name: string }[] = [];
  const restored: string[] = [], rekeyed: { id: string; from: string; to: string }[] = [];
  const hiddenCarried: { id: string; from: string; name: string }[] = [];
  const seen = new Set<string>();
  // Re-keying sources: the register's entries no incoming row points at, and the incoming rows with an unknown id, by body and name.
  const incomingIds = new Set(kept.map((e) => stableId(sourceId, e.source_record_id)));
  const orphans = new Map<string, any[]>(), strangers = new Map<string, number>();
  if (o.rekeys) {
    for (const r of existing) if (!incomingIds.has(r.id)) orphans.set(sameEntryKey(r), [...(orphans.get(sameEntryKey(r)) ?? []), r]);
    for (const e of kept) if (!have.has(stableId(sourceId, e.source_record_id))) strangers.set(sameEntryKey(e), (strangers.get(sameEntryKey(e)) ?? 0) + 1);
  }
  // A hidden entry must not come back under a new id: hidden rows of this source by body and name.
  const hidden = new Map<string, any>();
  for (const r of existing) if (r.hidden_at && !hidden.has(sameEntryKey(r))) hidden.set(sameEntryKey(r), r);
  let matched = 0;
  for (const e of kept) {
    let id = stableId(sourceId, e.source_record_id);
    let old = have.get(id);
    if (!old && o.rekeys) {
      const k = sameEntryKey(e), cands = orphans.get(k) ?? [];
      if (cands.length === 1 && strangers.get(k) === 1 && norm(e.name_original)) { old = cands[0]; rekeyed.push({ id: old.id, from: old.source_record_id, to: e.source_record_id }); id = old.id; }
    }
    seen.add(id);
    const row: RegisterRow = { ...e, id, kind: kindOf(sourceId) };
    if (!old) {
      inserts.push(row); changes.push({ system_id: id, change: 'new', fields: [], name: e.name_original! });
      const h = hidden.get(sameEntryKey(e));
      if (h && norm(e.name_original)) hiddenCarried.push({ id, from: h.id, name: e.name_original! });
      continue;
    }
    if (!old.withdrawn_at) matched++;
    for (const f of byKey.get(e.source_record_id)!.keep) (row as any)[f] = old[f] ?? null;
    const fields: FieldDiff[] = [];
    for (const f of DIFF_FIELDS) if (nul(old[f]) !== nul((row as any)[f])) fields.push({ field: f, from: short(nul(old[f])), to: short(nul((row as any)[f])) });
    if (old.withdrawn_at) { fields.push({ field: 'withdrawn_at', from: new Date(old.withdrawn_at).toISOString().slice(0, 10), to: null }); restored.push(id); }
    if (fields.length) { updates.push(row); changes.push({ system_id: id, change: 'changed', fields, name: e.name_original! }); }
    else if (old.source_record_id !== e.source_record_id) updates.push(row);   // only the source's own id moved: stored, but not a change of the entry
    else touched.push(id);
  }
  const withdrawn = existing.filter((r) => !r.withdrawn_at && !seen.has(r.id));
  for (const r of withdrawn) changes.push({ system_id: r.id, change: 'withdrawn', fields: [], name: r.name_original });
  return { rows: kept.length, inserts, updates, touched, withdrawn: withdrawn.map((r) => r.id), restored, changes, problems, matched, rekeyed, hiddenCarried };
}

function summarise(sourceId: string, inRegister: number, d: ReturnType<typeof diffSource>): SourceResult {
  const changed_fields: Record<string, number> = {};
  for (const c of d.changes) for (const f of c.fields) changed_fields[f.field] = (changed_fields[f.field] ?? 0) + 1;
  const changedN = d.changes.filter((c) => c.change === 'changed').length;
  return { source_id: sourceId, status: 'ok', rows: d.rows, in_register: inRegister, unchanged: d.rows - d.inserts.length - changedN, new: d.inserts.length, changed: changedN, withdrawn: d.withdrawn.length, restored: d.restored.length,
    matched: d.matched, ...(d.rekeyed.length ? { rekeyed: d.rekeyed.length } : {}), ...(d.hiddenCarried.length ? { hidden_carried: d.hiddenCarried } : {}),
    changed_fields, examples: d.changes.filter((c) => c.change !== 'new' || d.inserts.length <= 5).slice(0, 5).map((c) => ({ id: c.system_id, change: c.change, name: c.name, fields: c.fields.slice(0, 6) })), problems: d.problems.length };
}

/** A free snapshot id for a run at `now`: the month, or the month with -r2, -r3 … when that month already has one. */
async function nextSnapshotId(db: Db, now: Date): Promise<string> {
  const base = periodOf(now);
  const taken = new Set((await db.query<{ id: string }>(`SELECT id FROM algo_snapshots WHERE id = $1 OR id LIKE $2`, [base, `${base}-r%`])).rows.map((r) => r.id));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-r${n}`)) return `${base}-r${n}`;
}

export async function runRefresh(db: Db, deps: RefreshDeps = {}, o: { sources?: string[] | null; dryRun?: boolean; by?: string; runId?: number | null } = {}): Promise<RefreshResult> {
  const started = nowOf(deps);
  const adapters = deps.adapters ?? ADAPTERS;
  const log: RefreshResult['log'] = [];
  const note = (level: 'info' | 'warn' | 'error', message: string) => { log.push({ at: new Date().toISOString(), level, message: message.slice(0, 600) }); };
  if (!(await db.query(`SELECT 1 FROM algo_snapshots LIMIT 1`)).rows.length) throw new Error('the register has not been imported (npm run register:import-snapshot)');
  // A source whose automatic refresh was switched off in the admin panel is left as it is (carried forward).
  const known = new Map((await db.query<any>(`SELECT id, ingested, refresh_mode FROM algo_sources WHERE refresh_enabled`)).rows.map((s) => [s.id, s]));
  const off = (await db.query<{ id: string }>(`SELECT id FROM algo_sources WHERE NOT refresh_enabled AND refresh_mode = 'automatic'`)).rows.map((s) => s.id);
  if (off.length) note('info', `automatic refresh switched off in the admin panel, carried forward: ${off.join(', ')}`);
  const wanted = o.sources?.length ? new Set(o.sources) : null;
  if (wanted) for (const id of wanted) if (!Object.values(adapters).some((a) => a.sources.includes(id))) throw Object.assign(new Error(`no automatic download for source "${id}"`), { code: 'invalid' });
  const todo = Object.values(adapters).filter((a) => a.sources.some((s) => known.has(s) && (!wanted || wanted.has(s))));
  // The snapshot of this run is recorded with the FIRST source that is refreshed (in the same transaction as its rows).
  // A run in which every source fails therefore records no snapshot: the public "data as of" does not move, and a
  // crash before the first source leaves nothing behind.
  const dry = !!o.dryRun;
  let snapshot: string | null = null;
  const openSnapshot = async (tx: Db): Promise<string> => {
    if (snapshot) return snapshot;
    const id = await nextSnapshotId(tx, started);
    await tx.query(`INSERT INTO algo_snapshots (id, kind, data_as_of, built_at, created_by) VALUES ($1, 'refresh', $2, $2, $3)`, [id, started.toISOString(), o.by ?? 'refresh']);
    if (o.runId) await tx.query(`UPDATE algo_runs SET snapshot = $2 WHERE id = $1`, [o.runId, id]);
    return (snapshot = id);
  };
  const results: SourceResult[] = [];
  const raws: { sourceIds: string[]; files: RawFile[] }[] = [];
  const failSource = async (id: string, error: string, inRegister: number) => {
    results.push({ source_id: id, status: 'failed', error, rows: 0, in_register: inRegister, unchanged: 0, new: 0, changed: 0, withdrawn: 0, restored: 0, changed_fields: {}, examples: [], problems: 0 });
    note('error', `${id}: ${error}. Last month's rows are kept.`);
    if (!dry) await db.query(`UPDATE algo_sources SET last_refresh_status = 'failed', last_refresh_error = $2, updated_at = now() WHERE id = $1`, [id, error.slice(0, 500)]);
  };

  // Every download first, then the writes. A run that could not reach a large share of the hosts it tried is a network
  // outage (DNS down, no route): it writes nothing at all, not even "failed" on the sources (QA F2).
  const network = new NetworkTracker();
  const fetched: { adapter: Adapter; ids: string[]; counts: Map<string, number>; out?: Awaited<ReturnType<Adapter['run']>>; error?: string }[] = [];
  for (const adapter of todo) {
    const ids = adapter.sources.filter((s) => known.has(s) && (!wanted || wanted.has(s)));
    const counts = new Map<string, number>();
    for (const id of ids) counts.set(id, (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM algo_systems WHERE source_id = $1 AND withdrawn_at IS NULL`, [id])).rows[0]!.n);
    try {
      const ctx = createContext({ fetcher: deps.fetcher, now: nowOf(deps), gapMs: deps.gapMs, network, log: (m) => note('info', `${adapter.name}: ${m}`) });
      fetched.push({ adapter, ids, counts, out: await adapter.run(ctx) });
    } catch (e) { fetched.push({ adapter, ids, counts, error: (e as Error).message }); }
  }
  if (network.tripped()) {
    const message = network.message();
    note('error', message);
    return { run_id: o.runId ?? null, snapshot: null, dry_run: dry, status: 'failed', started_at: started.toISOString(), finished_at: new Date().toISOString(),
      totals: { sources: 0, ok: 0, failed: 0, rows: 0, new: 0, changed: 0, withdrawn: 0, restored: 0, carried_forward: 0 }, sources: [], log, network_error: message };
  }
  for (const { adapter, ids, counts, out, error } of fetched) {
    if (!out) {
      for (const id of ids) await failSource(id, error ?? 'download failed', counts.get(id)!);
      continue;
    }
    raws.push({ sourceIds: ids, files: out.raw });
    for (const n of out.notes ?? []) note('info', `${adapter.name}: ${n}`);
    for (const id of ids) {
      const incoming = out.rows[id];
      const inRegister = counts.get(id)!;
      if (!incoming) { await failSource(id, 'the download did not contain this source', inRegister); continue; }
      const existing = (await db.query<any>(`SELECT * FROM algo_systems WHERE source_id = $1`, [id])).rows;
      const d = diffSource(id, incoming, existing, { rekeys: !!adapter.rekeys });
      if (d.rows === 0 || d.rows < inRegister * MIN_SHARE) {
        await failSource(id, `the source returned ${d.rows} rows where the register holds ${inRegister}: this looks like a change of format, not ${inRegister - d.rows} withdrawals`, inRegister);
        continue;
      }
      // Enough rows came back, but are they the SAME entries? If most of the register's entries are not found again the
      // source has changed its ids or its format: accepting that would withdraw everything and add it all again as new.
      if (!adapter.rekeys && inRegister >= MIN_MATCH_ROWS && d.matched < inRegister * MIN_SHARE) {
        await failSource(id, `only ${d.matched} of the ${inRegister} entries the register holds were found again among the ${d.rows} rows returned (${d.inserts.length} rows have ids the register does not know): `
          + `this looks like a change of the source's ids or format, not ${d.withdrawn.length} withdrawals and ${d.inserts.length} new systems`, inRegister);
        continue;
      }
      const res = summarise(id, inRegister, d);
      results.push(res);
      note('info', `${id}: ${res.rows} rows retrieved; ${res.new} new, ${res.changed} changed, ${res.withdrawn} withdrawn, ${res.unchanged} unchanged${d.rekeyed.length ? `; ${d.rekeyed.length} recognised by body and name under a new id of the source` : ''}`);
      for (const h of d.hiddenCarried) note('warn', `${id}: new row ${h.id} "${h.name.slice(0, 120)}" has the same public body and name as the hidden entry ${h.from}: it arrives hidden. Unhide it in the admin panel if it is a different system.`);
      if (dry) continue;
      const at = nowOf(deps).toISOString();
      await db.transaction(async (tx) => {
        const snap = await openSnapshot(tx);
        await insertSystems(tx, d.inserts, snap);
        await updateSystems(tx, d.updates, snap);
        for (const h of d.hiddenCarried) {
          await tx.query(`UPDATE algo_systems n SET hidden_at = now(), hidden_by = o.hidden_by, hidden_reason = o.hidden_reason FROM algo_systems o WHERE n.id = $1 AND o.id = $2 AND n.hidden_at IS NULL`, [h.id, h.from]);
          await tx.query(`INSERT INTO algo_admin_log (system_id, actor, action, note) VALUES ($1, 'monthly refresh', 'hidden', $2)`, [h.id, `Arrived hidden: same public body and name as the hidden entry ${h.from}, which the source now lists under a new id.`]);
        }
        if (d.touched.length) await tx.query(`UPDATE algo_systems SET last_seen = $2, retrieved_at = $3 WHERE id = ANY($1::text[])`, [d.touched, snap, at]);
        if (d.restored.length) await tx.query(`UPDATE algo_systems SET withdrawn_at = NULL WHERE id = ANY($1::text[])`, [d.restored]);
        if (d.withdrawn.length) await tx.query(`UPDATE algo_systems SET withdrawn_at = $2, updated_at = now() WHERE id = ANY($1::text[])`, [d.withdrawn, at]);
        await recordVersion(tx, 'algo_systems', [...d.inserts.map((r) => r.id), ...d.updates.map((r) => r.id), ...d.hiddenCarried.map((h) => h.id), ...d.restored, ...d.withdrawn],
          { by: 'monthly refresh', reason: `Register refresh ${snap} of source ${id}`, origin: 'algorithms.refresh' });   // shared record versions (M1.11)
        const rows = d.changes.map((c) => ({ system_id: c.system_id, change: c.change, fields: c.change === 'withdrawn' ? [{ field: 'withdrawn_at', from: null, to: at.slice(0, 10) }] : c.fields }));
        for (let i = 0; i < rows.length; i += 400) {
          await tx.query(`INSERT INTO algo_changes (snapshot, system_id, source_id, change, fields) SELECT $1, x.system_id, $2, x.change, x.fields FROM jsonb_to_recordset($3::jsonb) AS x(system_id text, change text, fields jsonb)`,
            [snap, id, JSON.stringify(rows.slice(i, i + 400))]);
        }
        await tx.query(`UPDATE algo_sources SET last_refreshed = $2, retrieved_at = $2, last_refresh_status = 'ok', last_refresh_error = NULL, last_refresh_snapshot = $3, entries_ingested = $4,
            entries_in_source = coalesce($5, entries_in_source), last_refresh_stats = $6::jsonb, updated_at = now() WHERE id = $1`,
          [id, at, snap, d.rows, out.entriesInSource?.[id] ?? null, JSON.stringify({ rows: res.rows, new: res.new, changed: res.changed, withdrawn: res.withdrawn, restored: res.restored })]);
      });
    }
  }

  const ok = results.filter((r) => r.status === 'ok'), failed = results.filter((r) => r.status === 'failed');
  const sum = (k: 'rows' | 'new' | 'changed' | 'withdrawn' | 'restored') => ok.reduce((n, r) => n + r[k], 0);
  let carried = 0;
  const status: RefreshResult['status'] = !results.length || !ok.length ? 'failed' : failed.length ? 'partial' : 'completed';
  if (!snapshot && !dry) note('error', 'no source could be refreshed: no snapshot was recorded and the date of the data did not move');
  if (snapshot) {
    if (failed.length) await db.query(`UPDATE algo_sources SET last_refresh_snapshot = $1 WHERE id = ANY($2::text[])`, [snapshot, failed.map((r) => r.source_id)]);
    // Every other source of the register is carried forward as it is. (A run limited to some sources says nothing about the rest.)
    if (!wanted) carried = (await db.query(`UPDATE algo_sources SET last_refresh_status = 'carried_forward', last_refresh_snapshot = $1, updated_at = now()
      WHERE ingested AND NOT (id = ANY($2::text[])) RETURNING id`, [snapshot, results.map((r) => r.source_id)])).rows.length;
    await refreshDuplicateFlags(db);
    const root = deps.storageDir;
    try {
      for (const r of raws) for (const f of r.files) await storeRegisterFile(db, { relDir: `${snapshot}/raw/${r.sourceIds[0]}`, filename: f.name, data: f.data, kind: 'raw', snapshot, runId: o.runId ?? null, sourceId: r.sourceIds[0] }, root);
      await ensureWorkbook(db, { root, rebuild: true, now: nowOf(deps) });
    } catch (e) { note('error', `archive: ${(e as Error).message}`); }
    const totalRows = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM algo_systems WHERE withdrawn_at IS NULL`)).rows[0]!.n;
    await db.query(`UPDATE algo_snapshots SET stats = $2::jsonb, data_as_of = $3 WHERE id = $1`, [snapshot, JSON.stringify({ rows: totalRows, new: sum('new'), changed: sum('changed'), withdrawn: sum('withdrawn'),
      restored: sum('restored'), sources_refreshed: ok.length, sources_failed: failed.length, sources_carried_forward: carried, status }), nowOf(deps).toISOString()]);
  }
  const result: RefreshResult = { run_id: o.runId ?? null, snapshot, dry_run: !!o.dryRun, status, started_at: started.toISOString(), finished_at: new Date().toISOString(),
    totals: { sources: results.length, ok: ok.length, failed: failed.length, rows: sum('rows'), new: sum('new'), changed: sum('changed'), withdrawn: sum('withdrawn'), restored: sum('restored'), carried_forward: carried },
    sources: results, log };
  if (snapshot) {
    try { await storeRegisterFile(db, { relDir: snapshot, filename: `run-log-${snapshot}.json`, data: Buffer.from(JSON.stringify(result, null, 1)), kind: 'run_log', snapshot, runId: o.runId ?? null }, deps.storageDir); }
    catch (e) { note('error', `run log: ${(e as Error).message}`); }
  }
  return result;
}

// ---------------------------------------------------------------- runs (queue) and the worker job
export interface RunRow { id: number; period: string; trigger: string; status: string; only_sources: string[] | null; snapshot: string | null; requested_by: string; requested_at: string; started_at: string | null;
  finished_at: string | null; stats: any; sources: any[]; log: any[]; error: string | null }
const RUN_COLS = `id::int AS id, period, trigger, status, only_sources, snapshot, requested_by, requested_at, started_at, finished_at, stats, sources, log, error`;

/**
 * Queue a refresh for the worker. If one is already waiting or running, that one is returned and nothing is added: the
 * database itself allows one open run only (algo_runs_open_idx, migration 037), so two people pressing "Run refresh
 * now" at the same moment get the same run. A scheduled run that finds another run open is queued at a later tick.
 */
export async function queueRefresh(db: Db, o: { by: string; trigger: 'scheduled' | 'manual' | 'command_line'; sources?: string[] | null; now?: Date; period?: string }): Promise<{ run: RunRow; created: boolean }> {
  const openRun = async () => (await db.query<RunRow>(`SELECT ${RUN_COLS} FROM algo_runs WHERE status IN ('queued','running') ORDER BY id LIMIT 1`)).rows[0];
  const period = o.period ?? periodOf(o.now ?? new Date());
  for (let attempt = 0; attempt < 3; attempt++) {
    const open = await openRun();
    if (open && o.trigger !== 'scheduled') return { run: open, created: false };
    const scheduled = o.trigger === 'scheduled' ? (await db.query<RunRow>(`SELECT ${RUN_COLS} FROM algo_runs WHERE period = $1 AND trigger = 'scheduled'`, [period])).rows[0] : undefined;
    if (scheduled) return { run: scheduled, created: false };
    if (open) return { run: open, created: false };
    const r = (await db.query<RunRow>(`INSERT INTO algo_runs (period, trigger, only_sources, requested_by) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING ${RUN_COLS}`,
      [period, o.trigger, o.sources?.length ? o.sources : null, o.by])).rows[0];
    if (r) return { run: r, created: true };
    // Someone else queued a run between our look and our insert: look again (theirs is open now).
  }
  const run = await openRun() ?? (await db.query<RunRow>(`SELECT ${RUN_COLS} FROM algo_runs ORDER BY id DESC LIMIT 1`)).rows[0]!;
  return { run, created: false };
}

/** Carry out one queued run (the oldest). Returns null when nothing is waiting. */
export async function executeNextRun(db: Db, deps: RefreshDeps = {}): Promise<RunRow | null> {
  const run = (await db.query<RunRow>(`UPDATE algo_runs SET status = 'running', started_at = now(), stats = jsonb_set(stats, '{attempts}', to_jsonb(coalesce((stats->>'attempts')::int, 0) + 1))
    WHERE id = (SELECT id FROM algo_runs WHERE status = 'queued' ORDER BY id LIMIT 1) RETURNING ${RUN_COLS}`)).rows[0];
  if (!run) return null;
  try {
    const r = await runRefresh(db, deps, { sources: run.only_sources, by: run.requested_by, runId: run.id });
    await db.query(`UPDATE algo_runs SET status = $2, finished_at = now(), snapshot = $3, stats = stats || $4::jsonb, sources = $5::jsonb, log = $6::jsonb, error = $7 WHERE id = $1`,
      [run.id, r.status, r.snapshot, JSON.stringify(r.totals), JSON.stringify(r.sources.map(({ examples: _e, ...s }) => s)), JSON.stringify(r.log.slice(-300)), r.network_error ?? null]);
  } catch (e) {
    await db.query(`UPDATE algo_runs SET status = 'failed', finished_at = now(), error = $2 WHERE id = $1`, [run.id, (e as Error).message.slice(0, 500)]);
  }
  return (await db.query<RunRow>(`SELECT ${RUN_COLS} FROM algo_runs WHERE id = $1`, [run.id])).rows[0]!;
}

/**
 * Is the register's monthly refresh due at `now`? The Hub's own trigger moment and catch-up window (settings
 * "intel.monthly"). Returns the period of the trigger (its month), so a window that crosses a month end is one run.
 */
export function registerDue(now: Date, s: MonthlySettings): string | null {
  const t = openTrigger(now, s);
  return t ? periodOf(t) : null;
}
const dayOf = (d: Date) => d.toISOString().slice(0, 10);

/**
 * The worker job (every minute, under its own lock): on the Hub's monthly day and hour queue this month's refresh
 * once, then carry out whatever is waiting (the scheduled run, or one asked for in the admin panel).
 */
export async function registerJob(db: Db, deps: RefreshDeps = {}, o: { force?: boolean } = {}) {
  const now = nowOf(deps);
  if (!(await db.query(`SELECT 1 FROM algo_snapshots LIMIT 1`)).rows.length) return { skipped: 'the register has not been imported' };
  // A run left "running" by a worker that stopped. Only a run that started longer ago than the job lock lasts is taken
  // up again (three times at most): a younger one may still be worked on by whoever held the lock before us.
  await db.query(`UPDATE algo_runs SET status = CASE WHEN coalesce((stats->>'attempts')::int, 0) >= 3 THEN 'failed' ELSE 'queued' END,
    finished_at = CASE WHEN coalesce((stats->>'attempts')::int, 0) >= 3 THEN now() ELSE finished_at END,
    error = CASE WHEN coalesce((stats->>'attempts')::int, 0) >= 3 THEN 'interrupted three times' ELSE error END
    WHERE status = 'running' AND (started_at IS NULL OR started_at < now() - make_interval(mins => $1))`, [REGISTER_LOCK_MINUTES]);
  let queued: number | null = null, retried: number | null = null;
  const period = o.force ? periodOf(now) : registerDue(now, await monthlySettings(db));
  if (period) {
    const q = await queueRefresh(db, o.force ? { by: 'manual (command line)', trigger: 'command_line', now } : { by: 'scheduler', trigger: 'scheduled', now, period });
    if (q.created) queued = q.run.id;
    // The scheduled run of this period FAILED (no source could be refreshed): try it again once a day while the catch-up window is open.
    else if (!o.force && q.run.trigger === 'scheduled' && q.run.period === period && q.run.status === 'failed'
      && String(q.run.stats?.retry_day ?? (q.run.finished_at ? dayOf(new Date(q.run.finished_at)) : '')) < dayOf(now)) {
      const again = (await db.query<{ id: number }>(`UPDATE algo_runs SET status = 'queued', error = NULL, finished_at = NULL, stats = jsonb_build_object('retry_day', $2::text, 'retries', coalesce((stats->>'retries')::int, 0) + 1)
        WHERE id = $1 AND status = 'failed' AND NOT EXISTS (SELECT 1 FROM algo_runs WHERE status IN ('queued','running')) RETURNING id::int AS id`, [q.run.id, dayOf(now)])).rows[0];
      if (again) retried = again.id;
    }
  }
  const run = await executeNextRun(db, deps);
  return { queued, ...(retried ? { retried } : {}), ran: run ? { id: run.id, trigger: run.trigger, status: run.status, snapshot: run.snapshot, ...(run.stats ?? {}) } : null };
}

// ---------------------------------------------------------------- command line
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--source');
  const sources = i >= 0 && args[i + 1] ? args[i + 1]!.split(',').map((s) => s.trim()).filter(Boolean) : null;
  const dryRun = args.includes('--dry-run');
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const db = await openDb(loadConfig().databaseUrl);
  await migrate(db);
  try {
    // A dry run writes nothing and needs no lock. A real run holds the worker job's lock, so it never works at the same time as the scheduled refresh.
    const held = dryRun ? { busy: false as const, value: await runRefresh(db, {}, { sources, dryRun, by: 'npm run register:refresh' }) }
      : await withJobLock(db, REGISTER_JOB, REGISTER_LOCK_MINUTES, () => runRefresh(db, {}, { sources, dryRun, by: 'npm run register:refresh' }), { heartbeat: true });
    if (held.busy) throw new Error('The refresh is running already (the worker holds its lock). Nothing was started; try again when it has finished.');
    const r = held.value;
    console.log(`Global Algorithm Register refresh${dryRun ? ' (dry run: nothing was written)' : r.snapshot ? `: snapshot ${r.snapshot}` : ': no snapshot recorded (no source could be refreshed)'}: ${r.status}`);
    for (const s of r.sources) {
      console.log(s.status === 'ok'
        ? `  ${s.source_id}: ${s.rows} rows retrieved, register holds ${s.in_register}; ${s.unchanged} unchanged, ${s.new} new, ${s.changed} changed, ${s.withdrawn} withdrawn`
        : `  ${s.source_id}: FAILED: ${s.error}`);
      if (Object.keys(s.changed_fields).length) console.log(`      fields that differ: ${Object.entries(s.changed_fields).sort((a, b) => b[1] - a[1]).map(([f, n]) => `${f} ${n}`).join(', ')}`);
      if (args.includes('--examples')) for (const x of s.examples) console.log(`      ${x.change} ${x.id} ${x.name.slice(0, 60)}${x.fields.map((f) => `\n         ${f.field}: ${JSON.stringify(f.from)?.slice(0, 160)} -> ${JSON.stringify(f.to)?.slice(0, 160)}`).join('')}`);
    }
    for (const l of r.log.filter((l) => l.level !== 'info')) console.log(`  [${l.level}] ${l.message}`);
  } catch (e) { console.error((e as Error).message); process.exitCode = 1; }
  await db.close();
}
