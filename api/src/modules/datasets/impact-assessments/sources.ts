// Sources of the AI Impact Assessment Registry (M3.10). Free public sources only (owner's rule, 18 Nov 2026). The new
// ones are defined in modules/sources/code-sources.ts (registered by sources-sync); the algorithm registers that state
// assessments are already in the registry (from the Algorithm Register) and are linked here.
//   collect: true   read by the registry's own job (impact_assessment_collect_source) through its dataset connector;
//   collect: false  read through the Algorithm Register seed (seed.ts), read by a person, or not collected.
import type { Db } from '../../../db.js';

export interface AssessmentSource { id: string; role: 'official' | 'discovery' | 'secondary'; collect: boolean; note?: string }
const VIA_REGISTER = 'read through the Algorithm Register (its impact-assessment field); candidates by the register seed';
export const ASSESSMENT_SOURCES: AssessmentSource[] = [
  { id: 'ca-open-government-aia-ckan', role: 'official', collect: true, note: 'CKAN package_search, collection "aia"; Open Government Licence – Canada; no key' },
  { id: 'ca-aia-open-government', role: 'official', collect: false, note: VIA_REGISTER },
  { id: 'nl-algoritmeregister', role: 'official', collect: false, note: VIA_REGISTER },
  { id: 'uk-atrs', role: 'official', collect: false, note: VIA_REGISTER },
  { id: 'us-federal-ai-inventory-2025', role: 'official', collect: false, note: VIA_REGISTER },
  { id: 'us-ct-ai-inventory', role: 'official', collect: false, note: VIA_REGISTER },
  { id: 'ca-toronto-ai-register', role: 'official', collect: false, note: `${VIA_REGISTER} (licence not stated: flagged in the register)` },
  { id: 'fr-odap-inventaire', role: 'official', collect: false, note: VIA_REGISTER },
  { id: 'eu-ai-act-database', role: 'official', collect: false, note: 'the EU database will hold summaries of the fundamental-rights impact assessments of public deployers (AI Act Art. 49 and Annex VIII, Section C); not yet available' },
  { id: 'nl-rijksoverheid-dpia', role: 'official', collect: false, note: 'DPIAs published by the Dutch central government (CC0); read by a person' },
  { id: 'us-dhs-privacy-impact-assessments', role: 'official', collect: false, note: 'not collected: automated request refused (HTTP 403, 18 Nov 2026); a person may read it' },
  { id: 'int-commercial-ai-assessment-databases', role: 'secondary', collect: false, note: 'not collected: paid access' },
];

/** Link the registry's sources that exist in the source registry (idempotent; a person's later change of `collect` is kept). */
export async function linkAssessmentSources(db: Db, by = 'impact assessment sources') {
  let linked = 0;
  const missing: string[] = [];
  for (const s of ASSESSMENT_SOURCES) {
    const r = await db.query(`INSERT INTO obs_dataset_sources (dataset, source_id, role, collect, note, added_by) SELECT 'impact-assessments', id, $2, $3, $4, $5 FROM src_sources WHERE id = $1
      ON CONFLICT (dataset, source_id) DO NOTHING RETURNING source_id`, [s.id, s.role, s.collect, s.note ?? null, by]);
    if (r.rows.length) linked++;
    else if (!(await db.query(`SELECT 1 FROM src_sources WHERE id = $1`, [s.id])).rows.length) missing.push(s.id);
  }
  await db.query(`UPDATE src_sources s SET datasets = ARRAY(SELECT DISTINCT x FROM unnest(s.datasets || ARRAY['impact-assessments']) x ORDER BY 1)
    WHERE s.id IN (SELECT source_id FROM obs_dataset_sources WHERE dataset = 'impact-assessments') AND NOT ('impact-assessments' = ANY(s.datasets))`);
  const total = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM obs_dataset_sources WHERE dataset = 'impact-assessments'`)).rows[0]!.n);
  return { linked, total, missing };
}
