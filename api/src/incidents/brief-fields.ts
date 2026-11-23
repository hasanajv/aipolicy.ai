// M2.2 Incident Map brief fields (migration 191; docs/INCIDENT-MAP.md "Brief fields"): region, city, investigation date,
// proceeding, the date of the organisation's position (its text is `subject_position`), and the court / regulator /
// inquiry body as a canonical entity.
//
// Public only behind the configuration centre's `publication.incident_brief_fields_public` (off: their labels are a
// DRAFT awaiting the owner, site/src/content/drafts/public-fields.json). When on, the public case adds them as one
// object `brief`, and the CSV/Excel downloads add them as the LAST columns (the existing columns keep their order).
import type { Db } from '../db.js';
import { getSetting } from '../modules/config/store.js';

export const BRIEF_FIELDS = ['region', 'city', 'investigation_date', 'proceeding', 'subject_position_date', 'authority_entity_id', 'authority_role'] as const;
/** Export columns appended at the end when the switch is on (the authority by name and id). */
export const BRIEF_EXPORT_COLUMNS = ['region', 'city', 'investigation_date', 'proceeding', 'subject_position_date', 'authority_name', 'authority_entity_id', 'authority_role'] as const;

export const briefFieldsPublic = (db: Db) => getSetting<boolean>(db, 'publication.incident_brief_fields_public');

async function authorityNames(db: Db, ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  return new Map((await db.query<{ id: string; name: string }>(`SELECT id, name FROM ent_entities WHERE id = ANY($1::text[])`, [ids])).rows.map((r) => [r.id, r.name]));
}

/** The public `brief` object of one case row, or null when the switch is off. */
export async function publicBrief(db: Db, r: any): Promise<Record<string, unknown> | null> {
  if (!(await briefFieldsPublic(db))) return null;
  const names = await authorityNames(db, r.authority_entity_id ? [r.authority_entity_id] : []);
  return { region: r.region ?? null, city: r.city ?? null, investigation_date: r.investigation_date ?? null, proceeding: r.proceeding ?? null, subject_position_date: r.subject_position_date ?? null,
    authority: r.authority_entity_id ? { entity_id: r.authority_entity_id, name: names.get(r.authority_entity_id) ?? null, role: r.authority_role } : null };
}

/** The extra export columns for a list of case rows (by id), or null when the switch is off. */
export async function briefExportValues(db: Db, ids: string[]): Promise<Map<string, Record<string, unknown>> | null> {
  if (!(await briefFieldsPublic(db))) return null;
  const rows = ids.length ? (await db.query<any>(`SELECT id, ${BRIEF_FIELDS.join(', ')} FROM im_cases WHERE id = ANY($1::text[])`, [ids])).rows : [];
  const names = await authorityNames(db, rows.map((r) => r.authority_entity_id).filter(Boolean));
  return new Map(rows.map((r) => [r.id, { region: r.region, city: r.city, investigation_date: r.investigation_date, proceeding: r.proceeding, subject_position_date: r.subject_position_date,
    authority_name: r.authority_entity_id ? names.get(r.authority_entity_id) ?? null : null, authority_entity_id: r.authority_entity_id, authority_role: r.authority_role }]));
}
