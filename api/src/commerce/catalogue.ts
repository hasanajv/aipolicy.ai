// Product catalogue and commerce settings (migration 301; docs/COMMERCE.md §2–§3).
//
// Prices are the owner's decision: a product is a DRAFT with price "not set" until a Super Administrator sets a price;
// only then can it be published, and only a published product with a price can be sold (checkout refuses anything
// else). Trials are off unless the owner switched them on AND authorised a trial on the product.
import type { Db } from '../db.js';
import { FEATURES, FEATURE_LABEL, isFeature, type Feature } from '../account/entitlements.js';

export const KINDS = ['plan', 'addon', 'data_licence', 'api_access', 'service'] as const;
export const AUDIENCES = ['individual', 'professional', 'academic', 'institutional', 'enterprise', 'government'] as const;
export const BILLINGS = ['month', 'year', 'one_time', 'invoice'] as const;

export interface Product {
  id: string; key: string; name: string; kind: string; audience: string | null; billing: string; entitlements: Feature[]; allowances: Record<string, unknown>;
  description: string | null; price_usd: number | null; price_set_by: string | null; price_set_at: string | null; stripe_price_id: string | null;
  trial_days: number; trial_authorised_by: string | null; status: 'draft' | 'published' | 'retired'; published_at: string | null; retired_at: string | null; sort: number;
  created_at: string; updated_at: string;
}
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
export const productRow = (r: any): Product => ({
  id: r.id, key: r.key, name: r.name, kind: r.kind, audience: r.audience, billing: r.billing, entitlements: (r.entitlements ?? []).filter(isFeature), allowances: r.allowances ?? {},
  description: r.description, price_usd: r.price_usd == null ? null : Number(r.price_usd), price_set_by: r.price_set_by, price_set_at: iso(r.price_set_at),
  stripe_price_id: r.stripe_price_id, trial_days: r.trial_days, trial_authorised_by: r.trial_authorised_by, status: r.status, published_at: iso(r.published_at),
  retired_at: iso(r.retired_at), sort: r.sort, created_at: iso(r.created_at)!, updated_at: iso(r.updated_at)!,
});

export async function listProducts(db: Pick<Db, 'query'>, where = 'true', params: unknown[] = []): Promise<Product[]> {
  return (await db.query(`SELECT * FROM commerce_products WHERE ${where} ORDER BY sort, name`, params)).rows.map(productRow);
}
export async function productBy(db: Pick<Db, 'query'>, col: 'id' | 'key' | 'stripe_price_id', v: string): Promise<Product | null> {
  if (col === 'id' && !/^[0-9a-f-]{36}$/i.test(v)) return null;
  const r = (await db.query(`SELECT * FROM commerce_products WHERE ${col} = $1`, [v])).rows[0];
  return r ? productRow(r) : null;
}

/** Why a product cannot be bought by a reader through checkout now, or null when it can. */
export function notPurchasable(p: Product | null): string | null {
  if (!p) return 'not_found';
  if (p.status !== 'published') return 'not_published';
  if (p.price_usd == null) return 'price_not_set';
  if (p.billing === 'invoice') return 'contact_sales';          // institutional: contract and invoice
  if (!p.stripe_price_id) return 'not_set_up_for_payment';    // the owner has not linked a Stripe (test) price yet
  if (p.billing === 'one_time' && p.entitlements.length && !Number((p.allowances as any).access_days)) return 'not_set_up_for_payment';
  return null;
}

/** Validation of a product's editable fields; returns an error code or null. */
export function checkProduct(p: { entitlements?: string[]; allowances?: Record<string, unknown> }): string | null {
  if (p.entitlements && !p.entitlements.every(isFeature)) return 'unknown_entitlement';
  if (p.allowances) {
    for (const [k, v] of Object.entries(p.allowances)) {
      if (!/^[a-z_]{2,40}$/.test(k) || typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1e9) return 'invalid_allowance';
    }
  }
  return null;
}

/** The public form of a published product (GET /v1/commerce/products): DRAFT wording, no internal fields. */
export function publicProduct(p: Product, trialsEnabled: boolean) {
  return {
    key: p.key, name: p.name, kind: p.kind, audience: p.audience, billing: p.billing, description: p.description,
    price: p.price_usd == null ? null : { amount_usd: p.price_usd, currency: 'usd', interval: p.billing === 'month' || p.billing === 'year' ? p.billing : null },
    entitlements: p.entitlements.map((f) => ({ key: f, label: FEATURE_LABEL[f] })),
    allowances: p.allowances,
    trial_days: trialsEnabled ? p.trial_days : 0,
    purchase: p.billing === 'invoice' ? 'contact' : notPurchasable(p) ? 'unavailable' : 'checkout',
  };
}

// ------------------------------------------------------------------ settings
export interface CommerceSettings { trials_enabled: boolean; grace_days: number; premium_endpoints: string[]; updated_by: string; updated_at: string }
export async function readSettings(db: Pick<Db, 'query'>): Promise<CommerceSettings> {
  const r = (await db.query<any>('SELECT trials_enabled, grace_days, premium_endpoints, updated_by, updated_at FROM commerce_settings WHERE id = 1').catch(() => ({ rows: [] as any[] }))).rows[0];
  return { trials_enabled: !!r?.trials_enabled, grace_days: r?.grace_days ?? 0, premium_endpoints: r?.premium_endpoints ?? [], updated_by: r?.updated_by ?? 'default', updated_at: iso(r?.updated_at) ?? new Date(0).toISOString() };
}
/** A premium endpoint prefix: a /v1/ path, letters, digits, - _ / only; never the account, the commerce routes or health. */
export const validPremiumPrefix = (p: string) => /^\/v[12]\/[a-z0-9][a-z0-9/_-]{1,120}$/.test(p) && !/^\/v1\/(account|commerce|health|ready|openapi\.json|subscriptions|contact|reports|corrections)(\/|$)/.test(p);

export { FEATURES, FEATURE_LABEL };
