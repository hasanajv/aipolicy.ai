// Sources of the AI Socioeconomic Impact Observatory's trackers (docs/OBSERVATORIES.md §30.5). Free sources only; robots.txt
// and licences checked through the session proxy on 1 Dec 2026.
//   * int-socio-key-studies — the OpenAlex records of the curated key studies, plus the written-rule scan of the Research
//     Publications records (that record type's own collectors find the papers; nothing is collected twice);
//   * eu-eurostat-isoc-eb-ai — Eurostat's dissemination API (already in the registry; now collected automatically): the
//     official series of EUROSTAT_SERIES, CC BY 4.0;
//   * int-socio-survey-toplines — the published toplines of the curated surveys (Pew Research Center), read table by table.
import type { Db } from '../../../db.js';
import type { CodeSource } from '../../sources/code-sources.js';

const OBSV = { ref: 'modules/datasets/socioeconomic/sources.ts' };
const SOCIO_LENS = 'ai-socioeconomic-observatory';
export const STUDIES_SOURCE = 'int-socio-key-studies';
export const SURVEYS_SOURCE = 'int-socio-survey-toplines';
export const EUROSTAT_SOURCE = 'eu-eurostat-isoc-eb-ai';
export const EUROSTAT_API = 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/';

export const SOCIO_CODE_SOURCES: CodeSource[] = [
  { ...OBSV, id: STUDIES_SOURCE, name: 'Key empirical studies on AI and work, productivity and education (OpenAlex records of a curated list) and the evidence rules over Research Publications', category: 'research', official: false, tier: 4,
    basis: 'code:research', website: 'https://openalex.org/', api_url: 'https://api.openalex.org/works', datasets: ['socioeconomic-evidence', 'research-publications', SOCIO_LENS],
    connector: 'api_json', collection: 'automatic', access: 'public', licence: 'CC0-1.0',
    terms_note: 'OpenAlex metadata is CC0; abstracts are quoted only where the work\'s own licence allows reuse (CC BY, CC BY-SA, CC0, public domain). The API answered 200 without a key on 1 Dec 2026.',
    access_note: 'Collected once a month inside the monthly update: the curated studies (modules/datasets/socioeconomic/curated.ts) are read from OpenAlex and held as Research Publications records; every Research Publications record that meets the written evidence rules (rules.ts) becomes an evidence candidate.',
    enabled: true, country: 'INT', languages: ['en'], frequency_hours: 24 * 30 },
  { ...OBSV, id: SURVEYS_SOURCE, name: 'Published toplines of major public surveys on AI (curated list: Pew Research Center Global Attitudes Survey)', category: 'research', official: false, tier: 3,
    basis: 'code:research', website: 'https://www.pewresearch.org/', datasets: ['public-opinion-ai', SOCIO_LENS], connector: 'html_listing', collection: 'automatic', access: 'public', licence: null,
    terms_note: 'pewresearch.org: robots.txt allows the reports and toplines (1 Dec 2026); Pew permits use of its data with attribution. Only the published results are recorded, with the source.',
    access_note: 'Collected once a month inside the monthly update: each question of the curated toplines is read table by table (country labels paired with their rows of values); a result is proposed only when the table reads cleanly. New surveys are added by a person.',
    enabled: true, country: 'US', languages: ['en'], frequency_hours: 24 * 30 },
];

export interface SocioSourceLink { dataset: string; source: string; collect: boolean; note: string }
export const SOCIO_SOURCE_LINKS: SocioSourceLink[] = [
  { dataset: 'socioeconomic-evidence', source: STUDIES_SOURCE, collect: true, note: 'curated key studies (OpenAlex) and the written evidence rules over Research Publications' },
  { dataset: 'socioeconomic-indicators', source: EUROSTAT_SOURCE, collect: true, note: 'Eurostat API: the series of EUROSTAT_SERIES (CC BY 4.0)' },
  { dataset: 'public-opinion-ai', source: SURVEYS_SOURCE, collect: true, note: 'curated survey toplines, read table by table' },
  { dataset: 'socioeconomic-evidence', source: 'int-openalex-api', collect: false, note: 'found by the Research Publications collector; coded here by the written evidence rules' },
  { dataset: 'socioeconomic-evidence', source: 'int-ilo-ai-work', collect: false, note: 'ILO working papers: read by a person' },
  { dataset: 'socioeconomic-evidence', source: 'int-ssrn', collect: false, note: 'not collected: refused automated access' },
];
export const SOCIO_DATASETS = ['socioeconomic-evidence', 'socioeconomic-indicators', 'public-opinion-ai'] as const;

export async function linkSocioSources(db: Db, by = 'socioeconomic sources') {
  let linked = 0;
  const missing: string[] = [];
  for (const l of SOCIO_SOURCE_LINKS) {
    const r = await db.query(`INSERT INTO obs_dataset_sources (dataset, source_id, role, collect, note, added_by) SELECT $1, id, 'official', $3, $4, $5 FROM src_sources WHERE id = $2
      ON CONFLICT (dataset, source_id) DO NOTHING RETURNING source_id`, [l.dataset, l.source, l.collect, l.note, by]);
    if (r.rows.length) linked++;
    else if (!(await db.query(`SELECT 1 FROM src_sources WHERE id = $1`, [l.source])).rows.length) missing.push(l.source);
  }
  for (const ds of SOCIO_DATASETS) await db.query(`UPDATE src_sources s SET datasets = ARRAY(SELECT DISTINCT x FROM unnest(s.datasets || ARRAY[$1]) x ORDER BY 1)
    WHERE s.id IN (SELECT source_id FROM obs_dataset_sources WHERE dataset = $1) AND NOT ($1 = ANY(s.datasets))`, [ds]);
  return { linked, missing };
}

export async function socioSourcesToCollect(db: Db) {
  return (await db.query<{ id: string }>(`SELECT DISTINCT s.id FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id
    WHERE l.dataset = ANY($1::text[]) AND l.collect AND s.enabled AND s.access IN ('public','free_registration') AND s.auth_secret_name IS NULL ORDER BY s.id`, [[...SOCIO_DATASETS]])).rows.map((r) => r.id);
}
