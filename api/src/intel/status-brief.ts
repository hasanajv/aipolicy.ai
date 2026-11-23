// M2.5 Law & Standards: the brief's legal status, derived next to the native status (migration 190; docs/LAW-REVIEW.md §9).
//
// The derivation is intel/review.ts suggestBriefStatus() (written rules, tested per native value; no AI). It never
// changes a native value. Ambiguous records (for example "adopted" with an entry-into-force date in the past, a law in
// force recorded as not binding, no status at all) are left for a person: the published ones become review tasks
// (queue legal_status_brief) and are mapped here with a note, or in the M2.6 primary-source review note.
// A person's mapping is tied to the native inputs it was made for: when the record's status, dates or bindingness
// change, the mapping is no longer applied and the record is reviewed again.
import crypto from 'node:crypto';
import type { Db } from '../db.js';
import { getSetting } from '../modules/config/store.js';
import { suggestBriefStatus, BRIEF_STATUSES, type BriefStatus } from './review.js';

const inputsOf = (r: any) => ({ kind: r.kind, subtype: r.subtype ?? null, status: r.status ?? null, binding: r.binding ?? null, in_force_on: r.in_force_on ?? null, ends_on: r.ends_on ?? null });
const hashOf = (o: unknown) => crypto.createHash('sha256').update(JSON.stringify(o)).digest('hex').slice(0, 24);

/**
 * Derive every current record (idempotent). A row is rewritten only when its inputs changed or when the date makes a
 * rule fire differently (dates in the past). Reconciliation: one row per current record.
 */
export async function syncStatusBriefs(outer: Db) {
  return outer.transaction(async (db) => {
    const recs = (await db.query<any>(`SELECT id, kind, subtype, status, binding, in_force_on, ends_on FROM intel_records WHERE deleted_at IS NULL AND merged_into IS NULL`)).rows;
    const cur = new Map((await db.query<any>(`SELECT record_id::text AS id, inputs_hash, derived_status, ambiguous, reasons FROM intel_status_briefs`)).rows.map((r) => [r.id, r]));
    const stats = { records: recs.length, created: 0, updated: 0, unchanged: 0, ambiguous: 0, by_status: {} as Record<string, number> };
    for (const r of recs) {
      const native = inputsOf(r), s = suggestBriefStatus(native);
      const key = s.suggested ?? 'none';
      stats.by_status[key] = (stats.by_status[key] ?? 0) + 1;
      if (s.ambiguous) stats.ambiguous++;
      // A row changes when its inputs change, or when the passing of time makes a date rule fire differently (the
      // derived values are compared, not only the inputs). A person's mapping is tied to the inputs hash only.
      const inputsHash = hashOf(native), c = cur.get(String(r.id));
      if (c && c.inputs_hash === inputsHash && c.derived_status === s.suggested && c.ambiguous === s.ambiguous && JSON.stringify(c.reasons ?? []) === JSON.stringify(s.reasons)) { stats.unchanged++; continue; }
      await db.query(`INSERT INTO intel_status_briefs (record_id, derived_status, ambiguous, reasons, native, inputs_hash, derived_at) VALUES ($1,$2,$3,$4::text[],$5::jsonb,$6, now())
        ON CONFLICT (record_id) DO UPDATE SET derived_status = EXCLUDED.derived_status, ambiguous = EXCLUDED.ambiguous, reasons = EXCLUDED.reasons, native = EXCLUDED.native,
          inputs_hash = EXCLUDED.inputs_hash, derived_at = now()`, [r.id, s.suggested, s.ambiguous, s.reasons, JSON.stringify(native), inputsHash]);
      if (c) stats.updated++; else stats.created++;
    }
    const rows = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_legal_status_brief`)).rows[0]!.n);
    const reconciliation = [{ check: 'one derived legal status per current record', expected: recs.length, actual: rows, ok: rows === recs.length }];
    if (!reconciliation[0]!.ok) throw Object.assign(new Error('legal status reconciliation failed'), { reconciliation });
    return { ...stats, reconciliation };
  });
}

export async function statusBriefSummary(db: Db) {
  const by = (await db.query<any>(`SELECT coalesce(legal_status_brief, 'none') AS status, basis, count(*)::int AS n, count(*) FILTER (WHERE record_state = 'published')::int AS published
    FROM intel_legal_status_brief GROUP BY 1, 2 ORDER BY 1, 2`)).rows;
  const t = (await db.query<any>(`SELECT count(*)::int AS total, count(*) FILTER (WHERE ambiguous)::int AS ambiguous, count(*) FILTER (WHERE awaiting_person)::int AS awaiting,
    count(*) FILTER (WHERE awaiting_person AND record_state = 'published')::int AS awaiting_published, count(*) FILTER (WHERE mapping_stale)::int AS stale, max(derived_at) AS derived_at FROM intel_legal_status_brief`)).rows[0];
  return { ...t, derived_at: t.derived_at ? new Date(t.derived_at).toISOString() : null, by, vocabulary: BRIEF_STATUSES };
}

export async function statusBriefList(db: Db, q: { awaiting?: boolean; published?: boolean; page?: number }) {
  const w = ['true'];
  if (q.awaiting) w.push('v.awaiting_person');
  if (q.published) w.push(`v.record_state = 'published'`);
  const page = Math.max(1, Math.min(200, q.page ?? 1));
  const items = (await db.query<any>(`SELECT v.record_id::text AS id, r.title, r.country, r.kind, r.subtype, v.native_status, v.record_state, v.legal_status_brief, v.basis, v.derived_status, v.ambiguous,
      v.reasons, v.awaiting_person, v.mapped_status, v.mapped_note, v.mapped_by, v.mapped_at, v.mapping_stale, r.binding, r.in_force_on, r.ends_on
    FROM intel_legal_status_brief v JOIN intel_records r ON r.id = v.record_id WHERE ${w.join(' AND ')} ORDER BY v.awaiting_person DESC, r.country NULLS LAST, r.title LIMIT 50 OFFSET $1`, [(page - 1) * 50])).rows
    .map((r) => ({ ...r, mapped_at: r.mapped_at ? new Date(r.mapped_at).toISOString() : null }));
  return { page, items };
}

/** A person maps an ambiguous (or any) record to the brief's vocabulary, with a note. The native status is unchanged. */
export async function mapStatusBrief(db: Db, id: string, b: { brief_status: BriefStatus; note: string }, by: string) {
  const r = (await db.query(`UPDATE intel_status_briefs SET mapped_status = $2, mapped_note = $3, mapped_by = $4, mapped_at = now(), mapped_inputs_hash = inputs_hash WHERE record_id::text = $1 RETURNING record_id`,
    [id, b.brief_status, b.note.trim(), by])).rows;
  return r.length === 1;
}

/** The public form (behind the `publication.legal_status_brief_public` setting, off by default): code and basis only. */
export async function publicStatusBrief(db: Db, ids: string[]): Promise<Map<string, { code: string | null; basis: string | null; awaiting_review: boolean }>> {
  if (!ids.length) return new Map();
  if (!(await getSetting<boolean>(db, 'publication.legal_status_brief_public'))) return new Map();
  const rows = (await db.query<any>(`SELECT record_id::text AS id, legal_status_brief, basis, awaiting_person FROM intel_legal_status_brief WHERE record_id::text = ANY($1::text[])`, [ids])).rows;
  return new Map(rows.map((r) => [r.id, { code: r.awaiting_person ? null : r.legal_status_brief, basis: r.awaiting_person ? null : r.basis, awaiting_review: r.awaiting_person }]));
}
