// Sources of the AI Procurement & Vendor Database (M3.6). Free public sources only (owner's rule, 18 Nov 2026); defined
// in modules/sources/code-sources.ts (registered by sources-sync) and linked here (obs_dataset_sources).
//   collect: true   read by the database's own job (procurement_collect_source) through its dataset connector;
//                   (SAM.gov only once the owner has stored the api.data.gov key: collect.ts sourceKey);
//   collect: false  read by a person (bulk files, portals), or not collected.
import type { Db } from '../../../db.js';

export interface ProcurementSource { id: string; role: 'official' | 'discovery' | 'secondary'; collect: boolean; note?: string }
export const PROCUREMENT_SOURCES: ProcurementSource[] = [
  { id: 'eu-ted-search-api', role: 'official', collect: true, note: 'TED Search API v3, anonymous; reuse free (Decision 2011/833/EU)' },
  { id: 'gb-contracts-finder-ocds', role: 'official', collect: true, note: 'OCDS API, OGL v3.0' },
  { id: 'gb-find-a-tender-ocds', role: 'official', collect: true, note: 'OCDS API, OGL v3.0' },
  { id: 'us-usaspending-awards-api', role: 'official', collect: true, note: 'USAspending API, public domain, no key' },
  { id: 'eu-ted-bulk-packages', role: 'official', collect: false, note: 'bulk XML; reader is a follow-up' },
  { id: 'us-sam-opportunities-api', role: 'official', collect: true, note: 'included — switches on when the owner stores the api.data.gov key in the configuration centre' },
  { id: 'int-ocp-data-registry', role: 'discovery', collect: false },
  ...['ca-qc-seao-ocds', 'bg-ppa-ocds', 'br-compras-gov-ocds', 'cl-chilecompra-ocds', 'de-bmi-beschaffungsamt-ocds', 'nl-tenderned-ocds', 'pe-oece-ocds', 'za-treasury-etenders-ocds',
    'gb-sct-public-contracts-ocds', 'zm-zppa-ocds', 'ec-sercop-ocds', 'gt-minfin-ocds', 'hn-oncae-ocds', 'gr-diavgeia-ocds', 'do-dgcp-ocds', 'ug-ppda-ocds']
    .map((id) => ({ id, role: 'official' as const, collect: false, note: 'OCDS bulk file (OCP Data Registry), read by a person' })),
  { id: 'au-austender-ocds', role: 'official', collect: false, note: 'not collected: robots.txt answers 403' },
  // Owner decisions of 18 Nov 2026, evening: included, read by a person like the other OCDS publishers.
  { id: 'rw-rppa-ocds', role: 'official', collect: false, note: 'OCDS bulk file, read by a person; records keep CC BY-NC-SA 4.0 (shown per record and in downloads)' },
  { id: 'ua-prozorro-ocds', role: 'official', collect: false, note: 'OCDS bulk file, read by a person; licence not stated by the publisher (shown per record)' },
  { id: 'ke-ppra-ocds', role: 'official', collect: false, note: 'OCDS bulk file, read by a person; licence not stated by the publisher (shown per record)' },
  { id: 'hr-narodne-novine-ocds', role: 'official', collect: false, note: 'OCDS bulk file, read by a person; licence not stated by the publisher (shown per record)' },
  { id: 'int-commercial-tender-databases', role: 'secondary', collect: false, note: 'not collected: paid access' },
];

/** Link the database's sources that exist in the registry (idempotent; a person's later change of `collect` is kept). */
export async function linkProcurementSources(db: Db, by = 'procurement sources') {
  let linked = 0;
  const missing: string[] = [];
  for (const s of PROCUREMENT_SOURCES) {
    const r = await db.query(`INSERT INTO obs_dataset_sources (dataset, source_id, role, collect, note, added_by) SELECT 'procurement', id, $2, $3, $4, $5 FROM src_sources WHERE id = $1
      ON CONFLICT (dataset, source_id) DO NOTHING RETURNING source_id`, [s.id, s.role, s.collect, s.note ?? null, by]);
    if (r.rows.length) linked++;
    else if (!(await db.query(`SELECT 1 FROM src_sources WHERE id = $1`, [s.id])).rows.length) missing.push(s.id);
  }
  await db.query(`UPDATE src_sources s SET datasets = ARRAY(SELECT DISTINCT x FROM unnest(s.datasets || ARRAY['procurement']) x ORDER BY 1)
    WHERE s.id IN (SELECT source_id FROM obs_dataset_sources WHERE dataset = 'procurement') AND NOT ('procurement' = ANY(s.datasets))`);
  const total = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM obs_dataset_sources WHERE dataset = 'procurement'`)).rows[0]!.n);
  return { linked, total, missing };
}
