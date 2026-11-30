// The model catalogue (brief Part VI 6.5; migration 276; docs/COST-CONTROLS.md §5): provider, model, list prices per
// million tokens, context limit, capabilities, availability, status and the date the price was last checked. It is the
// ONLY price source of the AI gateway. A model that is missing, unpriced, unavailable or disabled is refused by the
// gateway before any provider is contacted (its cost could not be counted toward the ledgers).
import type { Db } from '../db.js';

/** Prices per million tokens, keyed by model id (the shape the cost functions of ai/llm.ts use). */
export type Prices = Record<string, { input: number; output: number; cached?: number; per_image?: number }>;

export interface ModelRow {
  model: string; provider: 'openai' | 'anthropic'; input_usd_per_mtok: number | null; output_usd_per_mtok: number | null; cached_usd_per_mtok: number | null;
  per_image_usd: number | null; context_limit: number | null; max_output_tokens: number | null; capabilities: string[]; available: boolean;
  status: 'active' | 'deprecated' | 'disabled'; price_checked_on: string | null; note: string | null; updated_by: string | null; updated_at: string | null;
  /** The one model tried after a failure (migration 279); used only if it is not more expensive. null = stop. */
  fallback_model: string | null;
  /** Migration 280: the price was confirmed by an administrator from the provider's current price list. An unconfirmed
   *  price is never used: the model is refused, so no budget is computed from a guess. */
  price_confirmed: boolean;
}
const n = (v: unknown) => (v == null ? null : Number(v));
const row = (r: any): ModelRow => ({ model: r.model, provider: r.provider, input_usd_per_mtok: n(r.input_usd_per_mtok), output_usd_per_mtok: n(r.output_usd_per_mtok),
  cached_usd_per_mtok: n(r.cached_usd_per_mtok), per_image_usd: n(r.per_image_usd), context_limit: n(r.context_limit), max_output_tokens: n(r.max_output_tokens),
  capabilities: r.capabilities ?? [], available: !!r.available, status: r.status, price_checked_on: r.price_checked_on ? new Date(r.price_checked_on).toISOString().slice(0, 10) : null,
  note: r.note ?? null, updated_by: r.updated_by ?? null, updated_at: r.updated_at ? new Date(r.updated_at).toISOString() : null, fallback_model: r.fallback_model ?? null, price_confirmed: !!r.price_confirmed });

/** Every catalogue row (an older database without the table reads as empty: every model is then refused). */
export async function readCatalogue(db: Db): Promise<ModelRow[]> {
  return (await db.query<any>(`SELECT * FROM ai_models ORDER BY provider, model`).catch(() => ({ rows: [] as any[] }))).rows.map(row);
}

/** Usable for a new request: priced with a CONFIRMED price, available and not disabled. */
export const usable = (m: ModelRow) => m.available && m.status !== 'disabled' && m.price_confirmed && m.input_usd_per_mtok != null && m.output_usd_per_mtok != null;

/** Prices of the catalogue. `usableOnly` (the gateway): only models a new request may use. */
export function pricesOf(rows: ModelRow[], usableOnly = true): Prices {
  const out: Prices = {};
  for (const m of rows) {
    if (m.input_usd_per_mtok == null || m.output_usd_per_mtok == null || (usableOnly && !usable(m))) continue;
    out[m.model] = { input: m.input_usd_per_mtok, output: m.output_usd_per_mtok, ...(m.cached_usd_per_mtok != null ? { cached: m.cached_usd_per_mtok } : {}), ...(m.per_image_usd != null ? { per_image: m.per_image_usd } : {}) };
  }
  return out;
}
/** All priced models (for reports and estimates, including ones no longer offered). */
export async function catalogPrices(db: Db, usableOnly = false): Promise<Prices> { return pricesOf(await readCatalogue(db), usableOnly); }

export interface ModelPatch {
  provider: 'openai' | 'anthropic'; input_usd_per_mtok: number | null; output_usd_per_mtok: number | null; cached_usd_per_mtok?: number | null; per_image_usd?: number | null;
  context_limit?: number | null; max_output_tokens?: number | null; capabilities?: string[]; available: boolean; status: 'active' | 'deprecated' | 'disabled';
  price_checked_on?: string | null; note?: string | null; fallback_model?: string | null;
}
/** Adds or changes one model (the Cost Control Centre). An administrator entering both prices confirms them (from the
 *  provider's current price list); "price last checked" is today unless given. */
export async function upsertModel(db: Db, model: string, p: ModelPatch, by: string): Promise<ModelRow> {
  if (p.available && (p.input_usd_per_mtok == null || p.output_usd_per_mtok == null)) throw new Error('a model without input and output prices cannot be available');
  const r = (await db.query<any>(`INSERT INTO ai_models (model, provider, input_usd_per_mtok, output_usd_per_mtok, cached_usd_per_mtok, per_image_usd, context_limit, max_output_tokens,
      capabilities, available, status, price_checked_on, note, updated_by, updated_at, fallback_model, price_confirmed)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::text[],$10,$11,coalesce($12::date, current_date),$13,$14, now(), $15, $3::numeric IS NOT NULL AND $4::numeric IS NOT NULL)
    ON CONFLICT (model) DO UPDATE SET provider = EXCLUDED.provider, input_usd_per_mtok = EXCLUDED.input_usd_per_mtok, output_usd_per_mtok = EXCLUDED.output_usd_per_mtok,
      cached_usd_per_mtok = EXCLUDED.cached_usd_per_mtok, per_image_usd = EXCLUDED.per_image_usd, context_limit = EXCLUDED.context_limit, max_output_tokens = EXCLUDED.max_output_tokens,
      capabilities = EXCLUDED.capabilities, available = EXCLUDED.available, status = EXCLUDED.status, price_checked_on = EXCLUDED.price_checked_on, note = EXCLUDED.note,
      updated_by = EXCLUDED.updated_by, updated_at = now(), fallback_model = EXCLUDED.fallback_model, price_confirmed = EXCLUDED.price_confirmed
    RETURNING *`, [model, p.provider, p.input_usd_per_mtok, p.output_usd_per_mtok, p.cached_usd_per_mtok ?? null, p.per_image_usd ?? null, p.context_limit ?? null, p.max_output_tokens ?? null,
    p.capabilities ?? [], p.available, p.status, p.price_checked_on ?? null, p.note ?? null, by, p.fallback_model ?? null])).rows[0];
  return row(r);
}

/** Price of one request's tokens per million: the measure used to forbid automatic escalation to a dearer model. */
export const unitPrice = (prices: Prices, model: string | null | undefined, priceOf: (p: Prices, m: string | null | undefined) => Prices[string] | null) => {
  const p = priceOf(prices, model);
  return p ? p.input + p.output : Infinity;
};
