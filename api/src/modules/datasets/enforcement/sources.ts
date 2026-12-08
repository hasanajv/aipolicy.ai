// Sources of the Enforcement & Litigation Tracker (M3.2). Two groups, both free public sources only:
//   * official feeds and pages of enforcement authorities and courts ALREADY in the registry (registered by the Incident
//     Map intake, the newsroom or the Hub crawler): linked to the tracker here, not copied;
//   * new ones, defined in modules/sources/code-sources.ts (registered by sources-sync).
// `collect`: collected by the tracker's own job (candidates in review). Feeds of the Incident Map intake are read through
// their own connector (with its keyword rules), then filtered by the tracker's rules. Everything else is read by a
// person until a connector configuration has been set and tested in the registry.
import type { Db } from '../../../db.js';

export interface TrackerSource { id: string; role: 'official' | 'court_portal' | 'secondary' | 'discovery'; collect: boolean; note?: string }
export const TRACKER_SOURCES: TrackerSource[] = [
  // collected automatically (RSS feeds of authorities and courts; the GOV.UK search API for CMA cases)
  { id: 'gb-cma-cases-api', role: 'official', collect: true, note: 'GOV.UK search API, OGL v3.0' },
  { id: 'fr-cnil-en', role: 'official', collect: true }, { id: 'im-fr-cnil', role: 'official', collect: true },
  { id: 'ca-opc-news', role: 'official', collect: true }, { id: 'us-cfpb-newsroom', role: 'official', collect: true }, { id: 'us-eeoc-newsroom', role: 'official', collect: true },
  { id: 'im-nl-ap', role: 'official', collect: true }, { id: 'im-se-imy', role: 'official', collect: true }, { id: 'au-accc-media', role: 'official', collect: true },
  { id: 'eu-edpb-news', role: 'official', collect: true }, { id: 'eu-cjeu-press', role: 'court_portal', collect: true },
  // registered, read by a person (pages and portals without a tested connector configuration, or switched off at their collector)
  { id: 'uk-ico-enforcement', role: 'official', collect: false }, { id: 'us-ftc-press', role: 'official', collect: false }, { id: 'us-ftc', role: 'official', collect: false },
  { id: 'ie-dpc-news', role: 'official', collect: false }, { id: 'it-garante-stampa', role: 'official', collect: false }, { id: 'ch-edoeb-medien', role: 'official', collect: false },
  { id: 'au-oaic-news', role: 'official', collect: false }, { id: 'eu-edps-press', role: 'official', collect: false }, { id: 'es-aepd', role: 'official', collect: false },
  { id: 'de-bfdi', role: 'official', collect: false }, { id: 'nl-ap', role: 'official', collect: false }, { id: 'no-datatilsynet', role: 'official', collect: false },
  { id: 'kr-pipc', role: 'official', collect: false }, { id: 'br-anpd', role: 'official', collect: false }, { id: 'sg-pdpc', role: 'official', collect: false },
  { id: 'uk-cma', role: 'official', collect: false }, { id: 'uk-ico', role: 'official', collect: false },
  { id: 'eu-edpb-oss-decisions', role: 'official', collect: false }, { id: 'eu-edpb-binding-decisions', role: 'official', collect: false },
  { id: 'eu-curia-infocuria', role: 'court_portal', collect: false }, { id: 'eu-cellar-sparql', role: 'court_portal', collect: false }, { id: 'coe-hudoc', role: 'court_portal', collect: false },
  { id: 'us-courtlistener-api', role: 'court_portal', collect: false, note: 'needs free account — owner creates (API token)' },
  { id: 'us-ftc-cases-proceedings', role: 'official', collect: false }, { id: 'fr-cnil-sanctions', role: 'official', collect: false },
  { id: 'es-aepd-resoluciones', role: 'official', collect: false }, { id: 'ca-opc-investigations', role: 'official', collect: false },
  // Phase 3 research, batch 1 (7 Dec 2026): sources the research read, searched in the monthly research run (SEARCH-RULES.md ENF-1..ENF-6)
  { id: 'us-or-doj-news', role: 'official', collect: false }, { id: 'us-ca-oag-news', role: 'official', collect: false }, { id: 'us-mn-ag-news', role: 'official', collect: false },
  { id: 'us-co-ag-news', role: 'official', collect: false }, { id: 'us-tx-oag-news', role: 'official', collect: false, note: 'refused automated requests on 7 Dec 2026 (HTTP 402)' },
  { id: 'us-fl-ag-news', role: 'official', collect: false, note: 'refused automated requests on 7 Dec 2026 (HTTP 403)' },
  { id: 'br-anpd-noticias', role: 'official', collect: false }, { id: 'br-mpf-noticias', role: 'official', collect: false }, { id: 'it-garante', role: 'official', collect: false },
  { id: 'us-doj-press', role: 'official', collect: true, note: 'US Department of Justice press feed (Incident Map intake); filtered by the tracker keyword rules' },
  // Deep research round 2, Europe (8 Dec 2026): new sources (SEARCH-RULES.md ENF-2, ENF-6, ENF-7)
  { id: 'de-hmbbfdi-news', role: 'official', collect: false }, { id: 'it-agcm-press', role: 'official', collect: false }, { id: 'eu-commission-presscorner', role: 'official', collect: false },
  { id: 'uk-find-case-law', role: 'court_portal', collect: false }, { id: 'de-nrwe-rechtsprechung', role: 'court_portal', collect: false },
  { id: 'de-olg-koeln-presse', role: 'court_portal', collect: false }, { id: 'de-lg-muenchen1-presse', role: 'court_portal', collect: false }, { id: 'de-gesetze-bayern', role: 'court_portal', collect: false },
  // Deep research round 2, Americas / Asia-Pacific / rest (8 Dec 2026): new sources (SEARCH-RULES.md ENF-3, ENF-4, ENF-5)
  { id: 'us-ny-ag-news', role: 'official', collect: false }, { id: 'us-va-oag-news', role: 'official', collect: false }, { id: 'us-az-ag-news', role: 'official', collect: false },
  { id: 'kr-korea-kr-press', role: 'official', collect: false },
  { id: 'au-esafety', role: 'official', collect: false, note: 'eSafety Commissioner (newsroom source); read by a person for formal warnings, directions and notices. Unreachable on 8 Dec 2026 (HTTP/2 stream error, HTTP 503).' },
  { id: 'int-commercial-legal-databases', role: 'secondary', collect: false, note: 'not collected: paid access' },
];

/** Link the tracker's sources that exist in the registry (idempotent; a person's later change of `collect` is kept). */
export async function linkTrackerSources(db: Db, by = 'enforcement sources') {
  let linked = 0;
  const missing: string[] = [];
  for (const s of TRACKER_SOURCES) {
    const r = await db.query(`INSERT INTO obs_dataset_sources (dataset, source_id, role, collect, note, added_by) SELECT 'enforcement', id, $2, $3, $4, $5 FROM src_sources WHERE id = $1
      ON CONFLICT (dataset, source_id) DO NOTHING RETURNING source_id`, [s.id, s.role, s.collect, s.note ?? null, by]);
    if (r.rows.length) linked++;
    else if (!(await db.query(`SELECT 1 FROM src_sources WHERE id = $1`, [s.id])).rows.length) missing.push(s.id);
  }
  // The registry lists every dataset a source feeds (sources-sync keeps the subscription, sources/sync.ts).
  await db.query(`UPDATE src_sources s SET datasets = ARRAY(SELECT DISTINCT x FROM unnest(s.datasets || ARRAY['enforcement']) x ORDER BY 1)
    WHERE s.id IN (SELECT source_id FROM obs_dataset_sources WHERE dataset = 'enforcement') AND NOT ('enforcement' = ANY(s.datasets))`);
  const total = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM obs_dataset_sources WHERE dataset = 'enforcement'`)).rows[0]!.n);
  return { linked, total, missing };
}
