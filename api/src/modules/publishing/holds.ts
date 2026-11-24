// Records HELD by an independent source check (migration 257, pub_holds; reports/PUBLICATION-2026-11-24.md).
//
// A held record stays unpublished. Its hold keeps what the checker found — the reason, the addresses it checked, the
// corrections it proposed and its evidence — and appears in the admin Review list (queue publication_held, grouped by
// database) until a person decides. The decision itself runs through the dataset's normal publication functions
// (admin/held.ts); this module only stores and reads the holds. SQL only (rule R4).
import type { Db } from '../../db.js';

export interface HoldInput {
  subject_type: 'obs_records' | 'gov_observations'; subject_id: string; dataset: string; title: string;
  check_name: string; checked_on: string; verdict: string; reason: string; checked_urls?: string[]; fixes?: Record<string, unknown>; evidence?: string | null; report?: string | null;
}
export interface Hold extends Required<Omit<HoldInput, 'evidence' | 'report'>> {
  id: number; evidence: string | null; report: string | null; state: 'held' | 'published' | 'rejected';
  decided_by: string | null; decided_at: string | null; decision_note: string | null; created_at: string;
}

/** Records a hold (once per record and check; an existing hold is kept as it is). Returns whether it was new. */
export async function addHold(db: Db, h: HoldInput): Promise<boolean> {
  const r = await db.query(`INSERT INTO pub_holds (subject_type, subject_id, dataset, title, check_name, checked_on, verdict, reason, checked_urls, fixes, evidence, report)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11,$12) ON CONFLICT (subject_type, subject_id, check_name) DO NOTHING RETURNING id`,
    [h.subject_type, h.subject_id, h.dataset, h.title.slice(0, 400), h.check_name, h.checked_on, h.verdict, h.reason, JSON.stringify(h.checked_urls ?? []), JSON.stringify(h.fixes ?? {}),
      h.evidence ?? null, h.report ?? null]);
  return r.rows.length > 0;
}

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
const shape = (r: any): Hold => ({ ...r, id: Number(r.id), checked_on: r.checked_on instanceof Date ? r.checked_on.toISOString().slice(0, 10) : String(r.checked_on).slice(0, 10),
  decided_at: iso(r.decided_at), created_at: iso(r.created_at)! });

export async function listHolds(db: Db, f: { dataset?: string; state?: string } = {}): Promise<Hold[]> {
  const w = ['true'], p: unknown[] = [];
  if (f.dataset) { p.push(f.dataset); w.push(`dataset = $${p.length}`); }
  if (f.state !== 'all') { p.push(f.state || 'held'); w.push(`state = $${p.length}`); }
  return (await db.query<any>(`SELECT * FROM pub_holds WHERE ${w.join(' AND ')} ORDER BY dataset, title, id`, p)).rows.map(shape);
}
export async function getHold(db: Db, id: number): Promise<Hold | null> {
  const r = (await db.query<any>(`SELECT * FROM pub_holds WHERE id = $1`, [id])).rows[0];
  return r ? shape(r) : null;
}
/** Closes (published, rejected) or annotates (held: "keep held") a hold with the person's decision. */
export async function decideHold(db: Db, id: number, state: 'held' | 'published' | 'rejected', by: { name: string; staffId: string | null }, note: string | null) {
  await db.query(`UPDATE pub_holds SET state = $2, decided_by = CASE WHEN $2 = 'held' THEN decided_by ELSE $3 END, decided_by_staff = CASE WHEN $2 = 'held' THEN decided_by_staff ELSE $4::uuid END,
      decided_at = CASE WHEN $2 = 'held' THEN decided_at ELSE now() END, decision_note = left(concat_ws(' | ', decision_note, $5::text), 4000), updated_at = now() WHERE id = $1`,
    [id, state, by.name, by.staffId, note ? `${new Date().toISOString().slice(0, 10)} ${by.name}: ${note}` : null]);
}
