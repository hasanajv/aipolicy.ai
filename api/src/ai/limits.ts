// Token and request limits of the AI gateway (brief Part VI 6.7; migration 277; docs/COST-CONTROLS.md §6). Stored in
// settings 'ai.limits', changed only in the Cost Control Centre (finance:edit, audited). Every value is bounded here,
// so a stored value can never switch a limit off: the bounds are the hard limits of the code.
import type { Db } from '../db.js';

export interface AiLimits {
  maxInputTokens: number;          // estimated input tokens of one request (system + input)
  maxOutputTokens: number;         // output tokens one request may ask for (the provider enforces it)
  maxDocumentChars: number;        // size of one document / text passed for processing
  maxDocumentsPerRequest: number;  // documents (or texts) in one request
  maxRecordsPerBatch: number;      // records in one batch request (e.g. texts to embed)
  maxConcurrent: number;           // provider requests in flight at once, per ledger
  maxExecutionMs: number;          // timeout of one provider request
  maxRetries: number;              // bounded retries of one provider request (by the SDK; never another model)
  askRequestsPerUserPerDay: number;
  askRequestsPerUserPerHour: number;
  askRequestsPerIpPerHour: number;
  askConcurrentPerUser: number;
}

export const DEFAULT_LIMITS: AiLimits = { maxInputTokens: 60_000, maxOutputTokens: 8_000, maxDocumentChars: 200_000, maxDocumentsPerRequest: 20, maxRecordsPerBatch: 100,
  maxConcurrent: 4, maxExecutionMs: 120_000, maxRetries: 1, askRequestsPerUserPerDay: 40, askRequestsPerUserPerHour: 15, askRequestsPerIpPerHour: 30, askConcurrentPerUser: 2 };

/** [min, max] of every limit: the code's hard bounds. */
export const LIMIT_BOUNDS: Record<keyof AiLimits, [number, number]> = {
  maxInputTokens: [100, 400_000], maxOutputTokens: [100, 64_000], maxDocumentChars: [1_000, 2_000_000], maxDocumentsPerRequest: [1, 200], maxRecordsPerBatch: [1, 2_000],
  maxConcurrent: [1, 32], maxExecutionMs: [5_000, 600_000], maxRetries: [0, 3], askRequestsPerUserPerDay: [0, 1_000], askRequestsPerUserPerHour: [0, 200],
  askRequestsPerIpPerHour: [0, 1_000], askConcurrentPerUser: [1, 8],
};

const clamp = (k: keyof AiLimits, v: unknown) => {
  const [lo, hi] = LIMIT_BOUNDS[k];
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : DEFAULT_LIMITS[k];
};
export const cleanLimits = (v: Partial<Record<keyof AiLimits, unknown>> | null | undefined): AiLimits =>
  Object.fromEntries((Object.keys(DEFAULT_LIMITS) as (keyof AiLimits)[]).map((k) => [k, v && k in v ? clamp(k, v[k]) : DEFAULT_LIMITS[k]])) as unknown as AiLimits;

let cache: { at: number; db: Db; value: AiLimits } | null = null;
export const clearAiLimitsCache = () => { cache = null; };

export async function readAiLimits(db: Db, fresh = false): Promise<AiLimits> {
  if (!fresh && cache && cache.db === db && Date.now() - cache.at < 15_000) return cache.value;
  const v = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'ai.limits'`).catch(() => ({ rows: [] as { value: any }[] }))).rows[0]?.value;
  const value = cleanLimits(v);
  cache = { at: Date.now(), db, value };
  return value;
}

export async function writeAiLimits(db: Db, patch: Partial<AiLimits>, by: string): Promise<AiLimits> {
  const next = cleanLimits({ ...(await readAiLimits(db, true)), ...patch });
  await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ('ai.limits', $1::jsonb, $2, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [JSON.stringify(next), by]);
  clearAiLimitsCache();
  return next;
}

/** A conservative estimate of input tokens: about three characters per token (most text averages nearer four). */
export const estimateTokens = (...texts: string[]) => Math.ceil(texts.reduce((n, t) => n + t.length, 0) / 3) + 16;
