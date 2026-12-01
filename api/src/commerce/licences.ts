// Institutional and data licences: their terms, checked against the dataset licences (migrations 065, 230;
// docs/COMMERCE.md §7).
//
// A commercial licence can add service (seats, delivery, update frequency, support, an agreed use) but can never grant
// more than the data's own licence allows:
//   * aipolicy's own work is CC BY 4.0 → attribution is always required; redistribution only "with attribution";
//   * third-party content keeps its source's terms (stated on every licence; never relicensed);
//   * a dataset whose licence the owner has not decided yet (ds_datasets.licence NULL) cannot be licensed;
//   * an aggregate-only dataset (the Bias Registry: ds_datasets.aggregate_only) can only be licensed as its published
//     aggregate tables — individual reports are never published or licensed, under any licence (also a CHECK, 304).
import { z } from 'zod';
import type { Db } from '../db.js';

export const USES = ['personal_research', 'academic', 'commercial', 'institutional'] as const;
export const REDISTRIBUTION = ['none', 'internal', 'with_attribution'] as const;
export const UPDATE_FREQUENCY = ['as_published', 'monthly', 'quarterly', 'annual'] as const;
export const SCOPES = ['published_records', 'aggregates_only'] as const;

export const termsSchema = z.object({
  use: z.enum(USES),
  redistribution: z.enum(REDISTRIBUTION),
  geography: z.union([z.literal('worldwide'), z.array(z.string().regex(/^[A-Z]{2}$/)).min(1).max(250)]),
  update_frequency: z.enum(UPDATE_FREQUENCY),
  datasets: z.array(z.object({ dataset: z.string().regex(/^[a-z0-9-]{2,60}$/), scope: z.enum(SCOPES) }).strict()).max(40),
  notes: z.string().trim().max(2000).optional(),
}).strict();
export type Terms = z.infer<typeof termsSchema>;

export const THIRD_PARTY_NOTE = 'Texts and data from other sources keep their own terms (see each source); this licence does not relicense them.';

/** Check licence terms against the datasets' own licences. Returns { ok, terms (with the fixed notes) } or an error. */
export async function checkTerms(db: Pick<Db, 'query'>, raw: unknown): Promise<{ ok: true; terms: Terms & { attribution_required: true; third_party: string; base_licences: Record<string, string> } } | { ok: false; error: string; detail?: string }> {
  const p = termsSchema.safeParse(raw);
  if (!p.success) return { ok: false, error: 'invalid_terms' };
  const t = p.data;
  const ids = [...new Set(t.datasets.map((d) => d.dataset))];
  if (ids.length !== t.datasets.length) return { ok: false, error: 'invalid_terms', detail: 'a dataset is listed twice' };
  const rows = ids.length ? (await db.query<{ id: string; licence: string | null; aggregate_only: boolean; status: string }>('SELECT id, licence, aggregate_only, status FROM ds_datasets WHERE id = ANY($1::text[])', [ids])).rows : [];
  const base: Record<string, string> = {};
  for (const d of t.datasets) {
    const r = rows.find((x) => x.id === d.dataset);
    if (!r || r.status === 'retired') return { ok: false, error: 'unknown_dataset', detail: d.dataset };
    if (!r.licence) return { ok: false, error: 'dataset_licence_not_decided', detail: d.dataset };
    if ((r.aggregate_only || d.dataset === 'bias-registry') && d.scope !== 'aggregates_only') return { ok: false, error: 'aggregates_only', detail: `${d.dataset}: only its published aggregate tables can be licensed; individual reports never are` };
    base[d.dataset] = r.licence;
  }
  return { ok: true, terms: { ...t, attribution_required: true, third_party: THIRD_PARTY_NOTE, base_licences: base } };
}

/** The next licence reference, LIC-<year>-<n>. */
export async function nextLicenceRef(db: Pick<Db, 'query'>): Promise<string> {
  const y = new Date().getUTCFullYear();
  const n = (await db.query<{ n: number }>(`SELECT count(*)::int + 1 AS n FROM commerce_licences WHERE reference LIKE $1`, [`LIC-${y}-%`])).rows[0]!.n;
  return `LIC-${y}-${String(n).padStart(4, '0')}`;
}

/** Active seats of a licence. */
export const seatsUsed = async (db: Pick<Db, 'query'>, licenceId: string) =>
  (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM commerce_licence_seats WHERE licence_id = $1 AND released_at IS NULL AND account_id IS NOT NULL', [licenceId])).rows[0]!.n;

/** Give a reader a seat (admin, or the reader through the licence's domain). Errors: seats_full, already_seated. */
export async function assignSeat(db: Pick<Db, 'query'>, licenceId: string, accountId: string, how: 'admin' | 'domain', by: string): Promise<{ ok: true; id: number } | { ok: false; error: 'seats_full' | 'already_seated' | 'not_found' }> {
  const l = (await db.query<{ seats: number }>('SELECT seats FROM commerce_licences WHERE id = $1 FOR UPDATE', [licenceId])).rows[0];
  if (!l) return { ok: false, error: 'not_found' };
  if ((await db.query('SELECT 1 FROM commerce_licence_seats WHERE licence_id = $1 AND account_id = $2 AND released_at IS NULL', [licenceId, accountId])).rows.length) return { ok: false, error: 'already_seated' };
  if ((await seatsUsed(db, licenceId)) >= l.seats) return { ok: false, error: 'seats_full' };
  const id = (await db.query<{ id: number }>(`INSERT INTO commerce_licence_seats (licence_id, account_id, how, assigned_by) VALUES ($1,$2,$3,$4) RETURNING id::int AS id`, [licenceId, accountId, how, by])).rows[0]!.id;
  await db.query(`INSERT INTO commerce_licence_events (licence_id, kind, actor, detail) VALUES ($1,'seat_assigned',$2,$3::jsonb)`, [licenceId, by, JSON.stringify({ seat: id, how })]);
  return { ok: true, id };
}

export const LICENCE_ACTIONS: Record<string, { from: string[]; to: string }> = {
  activate: { from: ['draft'], to: 'active' },
  suspend: { from: ['active'], to: 'suspended' },
  reactivate: { from: ['suspended'], to: 'active' },
  cancel: { from: ['draft', 'active', 'suspended'], to: 'cancelled' },
  expire: { from: ['active', 'suspended'], to: 'expired' },
};
