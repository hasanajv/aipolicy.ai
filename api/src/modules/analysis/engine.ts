// aipolicy 2.0, Phase 3, WP3.3 — the Analysis engine's store: configuration and switches, the content hash of the inputs,
// the cached computations (recomputed only when the inputs changed), the refresh run (the monthly-cycle job, mode B) and
// the methodology versions awaiting the owner's approval. No AI.
import crypto from 'node:crypto';
import type { Db } from '../../db.js';
import { computeOutput, configFor } from './compute.js';
import { CONFIG_LIMITS, DEFAULT_CONFIG, ENGINE_VERSION, FEATURES, OUTPUTS, QUERY_VERSIONS, SWITCHES, TIME_RELATIVE, type AnalysisConfig, type FeatureId, type OutputId, type SwitchId } from './definitions.js';
import { inputCounts, loadInputs, OUTPUT_INPUTS, type Inputs } from './inputs.js';
import { METHODOLOGY_PARTS, methodologyPart, partHash, type MethodologyPart } from './methodology.js';

export class AnalysisError extends Error {
  constructor(public code: string, message: string, public status: 400 | 403 | 404 | 409 = 400) { super(message); }
}
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v == null ? null : String(v));

// ------------------------------------------------------------------ configuration and switches
export async function getConfig(db: Db): Promise<AnalysisConfig> {
  const v = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'analysis.config'`)).rows[0]?.value ?? {};
  return { ...DEFAULT_CONFIG, ...v, enforcement_thresholds: { ...DEFAULT_CONFIG.enforcement_thresholds, ...(v.enforcement_thresholds ?? {}) } };
}
/** Validates and stores a change of the configuration (administrators; the route checks the role). */
export async function setConfig(db: Db, patch: Record<string, unknown>, by: string) {
  const cur = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'analysis.config'`)).rows[0]?.value ?? {};
  const next: Record<string, unknown> = { ...cur };
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'enforcement_thresholds') {
      if (!v || typeof v !== 'object') throw new AnalysisError('invalid', 'enforcement_thresholds must be an object of currency → amount');
      for (const [cur3, amt] of Object.entries(v as Record<string, unknown>)) {
        if (!/^[A-Z]{3}$/.test(cur3) || typeof amt !== 'number' || !(amt > 0) || amt > 1e13) throw new AnalysisError('invalid', `threshold for ${cur3}: a positive amount in a three-letter currency`);
      }
      next.enforcement_thresholds = { ...(cur.enforcement_thresholds ?? {}), ...(v as object) };
      continue;
    }
    const lim = (CONFIG_LIMITS as Record<string, [number, number]>)[k];
    if (!lim) throw new AnalysisError('invalid', `unknown setting ${k}`);
    if (typeof v !== 'number' || !Number.isFinite(v) || v < lim[0] || v > lim[1]) throw new AnalysisError('invalid', `${k} must be a number from ${lim[0]} to ${lim[1]}`);
    if (['signal_recent_months', 'ew_window_months', 'ew_min_count', 'benchmark_min_dimensions', 'gap_min_technology_records'].includes(k) && !Number.isInteger(v)) throw new AnalysisError('invalid', `${k} must be a whole number`);
    next[k] = v;
  }
  await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ('analysis.config', $1::jsonb, $2, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [JSON.stringify(next), by]);
  return getConfig(db);
}

export async function getSwitches(db: Db): Promise<Record<SwitchId, boolean>> {
  const v = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'analysis.switches'`)).rows[0]?.value ?? {};
  return { ...SWITCHES, ...Object.fromEntries(Object.keys(SWITCHES).map((k) => [k, v[k] === true])) } as Record<SwitchId, boolean>;
}
/** Benchmark ranking: may only be switched ON while the benchmark methodology of the current definitions is approved. */
export async function setSwitch(db: Db, id: string, on: boolean, by: string) {
  if (!(id in SWITCHES)) throw new AnalysisError('invalid', `unknown switch ${id}`);
  if (id === 'benchmark_ranking' && on) {
    await syncMethodologies(db);
    const m = (await methodologyStatus(db)).find((x) => x.part === 'benchmark');
    if (m?.status !== 'approved') throw new AnalysisError('methodology_not_approved', 'The benchmark ranking can only be switched on while the benchmark methodology of the current definitions is approved by the owner.', 409);
  }
  const cur = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'analysis.switches'`)).rows[0]?.value ?? {};
  await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ('analysis.switches', $1::jsonb, $2, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [JSON.stringify({ ...cur, [id]: on }), by]);
  return getSwitches(db);
}
/** The ranking is published only when the switch is on AND the current benchmark methodology is approved. */
export async function rankingPublished(db: Db) {
  if (!(await getSwitches(db)).benchmark_ranking) return false;
  return (await methodologyStatus(db)).find((x) => x.part === 'benchmark')?.status === 'approved';
}

// ------------------------------------------------------------------ public features (owner's on/off switches)
/** Which public analysis features are ON (settings 'analysis.features'; a feature never set keeps its default). */
export async function getFeatures(db: Db): Promise<Record<FeatureId, boolean>> {
  const v = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'analysis.features'`)).rows[0]?.value ?? {};
  return Object.fromEntries(Object.entries(FEATURES).map(([k, f]) => [k, typeof v[k] === 'boolean' ? v[k] : f.default])) as Record<FeatureId, boolean>;
}
/** The owner (a Super Administrator; the route checks the role) switches a public feature on or off. */
export async function setFeature(db: Db, id: string, on: boolean, by: string) {
  if (!(id in FEATURES)) throw new AnalysisError('invalid', `unknown feature ${id}`);
  if (typeof on !== 'boolean') throw new AnalysisError('invalid', 'on must be true or false');
  const cur = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'analysis.features'`)).rows[0]?.value ?? {};
  await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ('analysis.features', $1::jsonb, $2, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [JSON.stringify({ ...cur, [id]: on }), by]);
  return getFeatures(db);
}

// ------------------------------------------------------------------ hashing
/** Canonical JSON: object keys sorted, so the same content always gives the same bytes. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canonical((v as any)[k])).join(',') + '}';
  return JSON.stringify(v ?? null);
}
export function inputHash(id: OutputId, i: Inputs, cfg: AnalysisConfig, ref: string) {
  const h = crypto.createHash('sha256');
  h.update(canonical({ engine: ENGINE_VERSION, query: QUERY_VERSIONS[id], config: configFor(id, cfg), reference_month: TIME_RELATIVE.includes(id) ? ref : null }));
  for (const k of OUTPUT_INPUTS[id]!) { h.update('\n' + k + '\n'); h.update(canonical(i[k as keyof Inputs])); }
  return 'sha256:' + h.digest('hex');
}
export const referenceMonth = (d = new Date()) => d.toISOString().slice(0, 7);

// ------------------------------------------------------------------ refresh (the monthly-cycle job)
export interface RefreshResult { run_id: number; reference_month: string; outputs: Record<string, { input_hash: string; recomputed: boolean; ms: number; computation_id: number }>; ms: number; methodology: { new_drafts: number } }
export async function refreshAnalysis(db: Db, o: { by: string; mode?: 'B' | 'manual' | 'on_request'; force?: boolean; ref?: string; outputs?: OutputId[] }): Promise<RefreshResult> {
  const t0 = Date.now();
  const ref = o.ref ?? referenceMonth();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ref)) throw new AnalysisError('invalid', 'reference month must be YYYY-MM');
  const run = (await db.query<{ id: string }>(`INSERT INTO an_runs (run_by, mode) VALUES ($1, $2) RETURNING id`, [o.by, o.mode ?? 'B'])).rows[0]!.id;
  try {
    const inputs = await loadInputs(db);
    const cfg = await getConfig(db);
    const outputs: RefreshResult['outputs'] = {};
    for (const id of o.outputs ?? [...OUTPUTS]) {
      const t = Date.now();
      const hash = inputHash(id, inputs, cfg, ref);
      const have = (await db.query<{ id: string }>(`SELECT id FROM an_computations WHERE output = $1 AND input_hash = $2`, [id, hash])).rows[0];
      if (have && !o.force) {
        await db.query(`UPDATE an_computations SET last_checked_at = now() WHERE id = $1`, [have.id]);
        outputs[id] = { input_hash: hash, recomputed: false, ms: Date.now() - t, computation_id: Number(have.id) };
        continue;
      }
      const r = computeOutput(id, inputs, cfg, ref);
      const ms = Date.now() - t;
      const row = (await db.query<{ id: string }>(`INSERT INTO an_computations (output, query_version, reference_month, input_hash, config, result, coverage, input_counts, run_id, computed_by, duration_ms)
        VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7::jsonb,$8::jsonb,$9,$10,$11)
        ON CONFLICT (output, input_hash) DO UPDATE SET result = EXCLUDED.result, coverage = EXCLUDED.coverage, input_counts = EXCLUDED.input_counts, run_id = EXCLUDED.run_id,
          computed_by = EXCLUDED.computed_by, computed_at = now(), last_checked_at = now(), duration_ms = EXCLUDED.duration_ms, reference_month = EXCLUDED.reference_month
        RETURNING id`,
      [id, QUERY_VERSIONS[id], ref, hash, JSON.stringify(configFor(id, cfg)), JSON.stringify(r.data), JSON.stringify(r.coverage), JSON.stringify(inputCounts(inputs, OUTPUT_INPUTS[id]! as any)), run, o.by, ms])).rows[0]!;
      outputs[id] = { input_hash: hash, recomputed: true, ms, computation_id: Number(row.id) };
    }
    const methodology = await syncMethodologies(db);
    const res = { run_id: Number(run), reference_month: ref, outputs, ms: Date.now() - t0, methodology };
    await db.query(`UPDATE an_runs SET finished_at = now(), stats = $2::jsonb WHERE id = $1`, [run, JSON.stringify({ reference_month: ref, ms: res.ms,
      recomputed: Object.entries(outputs).filter(([, v]) => v.recomputed).map(([k]) => k), unchanged: Object.entries(outputs).filter(([, v]) => !v.recomputed).map(([k]) => k), new_methodology_drafts: methodology.new_drafts })]);
    return res;
  } catch (e) {
    await db.query(`UPDATE an_runs SET finished_at = now(), error = $2 WHERE id = $1`, [run, String((e as Error).message).slice(0, 2000)]);
    throw e;
  }
}

export interface Computation { id: number; output: OutputId; query_version: string; reference_month: string; input_hash: string; config: unknown; result: any; coverage: any; input_counts: any; computed_by: string; computed_at: string | null; last_checked_at: string | null; duration_ms: number | null }
const shape = (r: any): Computation => ({ ...r, id: Number(r.id), computed_at: iso(r.computed_at), last_checked_at: iso(r.last_checked_at) });
/** The latest computation of an output (the one the latest refresh found or made) under the CURRENT query version: a
 *  result computed by older rules is never served (the first request after a rule change recomputes it). */
export async function latestOutput(db: Db, id: OutputId, withResult = true): Promise<Computation | null> {
  const r = (await db.query<any>(`SELECT id, output, query_version, reference_month, input_hash, config, ${withResult ? 'result' : 'NULL AS result'}, coverage, input_counts, computed_by, computed_at, last_checked_at, duration_ms
    FROM an_computations WHERE output = $1 AND query_version = $2 ORDER BY last_checked_at DESC, id DESC LIMIT 1`, [id, QUERY_VERSIONS[id]])).rows[0];
  return r ? shape(r) : null;
}
/** The latest computation; on a database where the engine never ran, computes it once (bootstrap) and stores it. */
export async function outputOrCompute(db: Db, id: OutputId) {
  return (await latestOutput(db, id)) ?? (await refreshAnalysis(db, { by: 'first request', mode: 'on_request', outputs: [id] }), (await latestOutput(db, id))!);
}
export async function lastRuns(db: Db, limit = 10) {
  return (await db.query<any>(`SELECT id, run_by, mode, started_at, finished_at, stats, error FROM an_runs ORDER BY id DESC LIMIT $1`, [limit])).rows
    .map((r) => ({ ...r, id: Number(r.id), started_at: iso(r.started_at), finished_at: iso(r.finished_at) }));
}

// ------------------------------------------------------------------ methodology versions
/** Records the methodology text of every part; a changed text becomes a new DRAFT version (older drafts superseded). */
export async function syncMethodologies(db: Db) {
  let new_drafts = 0;
  for (const p of METHODOLOGY_PARTS) {
    const hash = partHash(p);
    const have = (await db.query(`SELECT 1 FROM an_methodologies WHERE part = $1 AND content_hash = $2`, [p, hash])).rows.length;
    if (have) continue;
    await db.transaction(async (tx) => {
      await tx.query(`UPDATE an_methodologies SET status = 'superseded' WHERE part = $1 AND status = 'draft'`, [p]);
      await tx.query(`INSERT INTO an_methodologies (part, version, content_hash, body) SELECT $1, coalesce(max(version), 0) + 1, $2, $3 FROM an_methodologies WHERE part = $1
        ON CONFLICT DO NOTHING`, [p, hash, methodologyPart(p)]);
    });
    new_drafts++;
  }
  return { new_drafts };
}
/** Per part: the version of the CURRENT definitions and its status (approved only if the owner approved this exact text). */
export async function methodologyStatus(db: Db) {
  const rows = (await db.query<any>(`SELECT part, version, content_hash, status, created_at, approved_by_name, approved_at, approval_note FROM an_methodologies ORDER BY part, version`)).rows;
  return METHODOLOGY_PARTS.map((p) => {
    const hash = partHash(p);
    const cur = rows.find((r) => r.part === p && r.content_hash === hash);
    return { part: p, content_hash: hash, version: cur ? Number(cur.version) : null, status: (cur?.status ?? 'draft') as 'draft' | 'approved' | 'superseded',
      created_at: iso(cur?.created_at), approved_by: cur?.approved_by_name ?? null, approved_at: iso(cur?.approved_at), approval_note: cur?.approval_note ?? null,
      earlier_versions: rows.filter((r) => r.part === p && r.content_hash !== hash).map((r) => ({ version: Number(r.version), status: r.status, approved_at: iso(r.approved_at) })) };
  });
}
/** The owner (a Super Administrator; the route checks the role) approves the current version of a part, with a note. */
export async function approveMethodology(db: Db, part: string, version: number, staff: { id: string; name: string }, note: string) {
  if (!(METHODOLOGY_PARTS as readonly string[]).includes(part)) throw new AnalysisError('not_found', 'unknown methodology part', 404);
  if (!note || !note.trim()) throw new AnalysisError('invalid', 'A note is required: it is kept with the approval.');
  await syncMethodologies(db);
  const r = (await db.query<any>(`SELECT id, content_hash, status FROM an_methodologies WHERE part = $1 AND version = $2`, [part, version])).rows[0];
  if (!r) throw new AnalysisError('not_found', 'no such version', 404);
  if (r.content_hash !== partHash(part as MethodologyPart)) throw new AnalysisError('stale_version', 'This version no longer matches the current definitions; approve the current draft.', 409);
  if (r.status === 'approved') return { already: true };
  await db.query(`UPDATE an_methodologies SET status = 'approved', approved_by_staff = $2, approved_by_name = $3, approved_at = now(), approval_note = $4 WHERE id = $1`, [r.id, staff.id, staff.name, note.trim().slice(0, 2000)]);
  return { already: false };
}
export const methodologyBody = (db: Db, part: string, version: number) =>
  db.query<any>(`SELECT body FROM an_methodologies WHERE part = $1 AND version = $2`, [part, version]).then((r) => r.rows[0]?.body ?? null);
