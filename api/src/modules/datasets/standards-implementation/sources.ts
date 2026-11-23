// Sources of the Standards Implementation Tracker (M3.18). Free public sources only (owner's rule, 18 Nov 2026): official
// acts and free public pages first; the standards texts themselves are sold and stay "not collected: paid access". The new
// ones are defined in modules/sources/code-sources.ts (registered by sources-sync); the algorithm registers whose entries
// name a standard, the EUR-Lex feeds and the three paid standards texts are already in the registry and are linked here.
//   collect: true   read by the tracker's own job (standards_collect_source) through a generic connector (configuration
//                   only) and turned into candidates by the written rules of collect.ts;
//   collect: false  read through the seed (seed.ts), read by a person, or not collected.
import type { Db } from '../../../db.js';

export interface StandardsSource { id: string; role: 'official' | 'discovery' | 'secondary'; collect: boolean; note?: string; keywords?: string[]; publisher?: string }
const VIA_REGISTER = 'read through the Algorithm Register: entries whose own text names a standard of the catalogue; candidates by the register seed (seed.ts)';
export const STANDARDS_SOURCES: StandardsSource[] = [
  // collected: the Commission's AI Act standardisation page (links to the Official Journal acts)
  { id: 'eu-ec-ai-act-standardisation', role: 'official', collect: true, note: 'links to Official Journal acts on harmonised standards (connector link pattern); CC BY 4.0',
    keywords: ['implementing decision', 'harmonised', 'OJ'], publisher: 'European Commission' },
  // official acts, read through the Law & Standards documents (seed) and by a person
  { id: 'eu-oj-harmonised-standards-ai', role: 'official', collect: false, note: 'implementing decisions publishing harmonised-standard references; read through documents already retrieved for Law & Standards records (seed) and by a person' },
  { id: 'eu-eurlex-rss', role: 'official', collect: false, note: 'Official Journal feeds; off until a person chooses the feed addresses (Law & Standards monitoring)' },
  { id: 'eu-eurlex-webservice', role: 'official', collect: false, note: 'needs the free EUR-Lex account the owner creates' },
  // algorithm registers whose entries name a standard (public bodies' own statements)
  { id: 'nl-algoritmeregister', role: 'official', collect: false, note: VIA_REGISTER },
  { id: 'uk-atrs', role: 'official', collect: false, note: VIA_REGISTER },
  { id: 'us-federal-ai-inventory-2025', role: 'official', collect: false, note: VIA_REGISTER },
  { id: 'us-sf-ai-use-inventory', role: 'official', collect: false, note: VIA_REGISTER },
  { id: 'gb-sct-ai-register', role: 'official', collect: false, note: VIA_REGISTER },
  { id: 'es-pv-catalogo-algoritmos', role: 'official', collect: false, note: VIA_REGISTER },
  { id: 'fi-helsinki-ai-register', role: 'official', collect: false, note: VIA_REGISTER },
  { id: 'au-nsw-ombudsman-adm-compendium', role: 'secondary', collect: false, note: `${VIA_REGISTER} (a compendium compiled by the NSW Ombudsman)` },
  { id: 'eu-jrc-pstw', role: 'secondary', collect: false, note: `${VIA_REGISTER} (a research compilation, not the public body's own register)` },
  // standards bodies' free public pages, read by a person (metadata only)
  { id: 'eu-cen-cenelec-ai-topic', role: 'official', collect: false, note: 'JTC 21 work; a standard under development is not an adopted one; linked and cited only' },
  { id: 'int-etsi-sai', role: 'official', collect: false, note: 'published deliverables (references, versions); metadata only' },
  { id: 'int-ieee-sa-standards', role: 'official', collect: false, note: 'status and dates of IEEE standards; metadata only' },
  { id: 'us-nist-ai-rmf', role: 'official', collect: false, note: 'versions and profiles of the AI RMF; NIST public information' },
  // not collected
  { id: 'eu-cen-cenelec-catalogue', role: 'official', collect: false, note: 'not collected: robots.txt disallows every agent' },
  { id: 'int-iso-catalogue', role: 'official', collect: false, note: 'not collected: automated requests answered with a challenge page' },
  { id: 'int-iso-standards-texts', role: 'official', collect: false, note: 'not collected: paid access (standards texts are sold)' },
  { id: 'int-iec-standards-texts', role: 'official', collect: false, note: 'not collected: paid access (standards texts are sold)' },
  { id: 'eu-cen-cenelec-standards-texts', role: 'official', collect: false, note: 'not collected: paid access (sold by national standards bodies)' },
];

/** Link the tracker's sources that exist in the registry (idempotent; a person's later change of `collect` or `keywords` is kept). */
export async function linkStandardsSources(db: Db, by = 'standards sources') {
  let linked = 0;
  const missing: string[] = [];
  for (const s of STANDARDS_SOURCES) {
    const r = await db.query(`INSERT INTO obs_dataset_sources (dataset, source_id, role, collect, keywords, note, added_by) SELECT 'standards-implementation', id, $2, $3, $4::text[], $5, $6 FROM src_sources WHERE id = $1
      ON CONFLICT (dataset, source_id) DO NOTHING RETURNING source_id`, [s.id, s.role, s.collect, s.keywords ?? [], s.note ?? null, by]);
    if (r.rows.length) linked++;
    else if (!(await db.query(`SELECT 1 FROM src_sources WHERE id = $1`, [s.id])).rows.length) missing.push(s.id);
  }
  await db.query(`UPDATE src_sources s SET datasets = ARRAY(SELECT DISTINCT x FROM unnest(s.datasets || ARRAY['standards-implementation']) x ORDER BY 1)
    WHERE s.id IN (SELECT source_id FROM obs_dataset_sources WHERE dataset = 'standards-implementation') AND NOT ('standards-implementation' = ANY(s.datasets))`);
  const total = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM obs_dataset_sources WHERE dataset = 'standards-implementation'`)).rows[0]!.n);
  return { linked, total, missing };
}
