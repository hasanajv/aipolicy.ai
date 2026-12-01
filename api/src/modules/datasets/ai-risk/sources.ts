// Sources of the AI Risk Intelligence Observatory's trackers (docs/OBSERVATORIES.md §29.5). Free sources only (owner's rule,
// 18 Nov 2026); robots.txt and licences checked through the session proxy on 1 Dec 2026.
//   * int-ai-risk-curated-sources — the official pages of the curated assessments and advisories (curated.ts): every
//     quoted statement is re-checked word for word each month;
//   * int-mitre-atlas-data — the MITRE ATLAS data release (Apache License 2.0), read from its GitHub distribution;
//   * the developers' newsrooms already in the registry (OpenAI, Anthropic, Microsoft) and Google's Threat Intelligence
//     Group blog (new here): a post is a candidate only when its TITLE matches the written misuse rule (collect.ts).
// Defined here and added to the registry by code-sources.ts; linked to the record types by linkRiskSources (idempotent).
import type { Db } from '../../../db.js';
import type { CodeSource } from '../../sources/code-sources.js';

const OBSV = { ref: 'modules/datasets/ai-risk/sources.ts' };
const RISK_LENS = 'ai-risk-observatory';
export const RISK_CURATED_SOURCE = 'int-ai-risk-curated-sources';
export const ATLAS_SOURCE = 'int-mitre-atlas-data';
export const GTIG_SOURCE = 'google-gtig-blog';
/** The ATLAS release pointer (names the current release file) and the folder of the release files. */
export const ATLAS_POINTER = 'https://raw.githubusercontent.com/mitre-atlas/atlas-data/main/dist/v6/ATLAS-latest.yaml';
export const ATLAS_DIST = 'https://raw.githubusercontent.com/mitre-atlas/atlas-data/main/dist/v6/';

export const RISK_CODE_SOURCES: CodeSource[] = [
  { ...OBSV, id: RISK_CURATED_SOURCE, name: 'Official AI risk assessments and government security advisories (curated list; quoted words re-checked monthly)', category: 'government', official: true, tier: 1,
    basis: 'code:government', website: 'https://internationalaisafetyreport.org/publications', datasets: ['ai-risk-register', 'ai-risk-assessments', 'ai-security-incidents', RISK_LENS],
    connector: 'html_listing', collection: 'automatic', access: 'public', licence: null,
    terms_note: 'Each official page answered 200 and its robots.txt allows it (1 Dec 2026): International AI Safety Report (Open Government Licence v3.0), NIST (US government work), GOV.UK (Open Government Licence v3.0), NCSC, Canadian Centre for Cyber Security, ENISA, FBI IC3. Only short statements are quoted, with their source.',
    access_note: 'Collected once a month inside the monthly update: an assessment, a register statement or an advisory of the curated list (modules/datasets/ai-risk/curated.ts) is proposed only while its official page still carries the quoted words, word for word. New assessments are added by a person.',
    enabled: true, country: 'INT', languages: ['en'], frequency_hours: 24 * 30 },
  { ...OBSV, id: ATLAS_SOURCE, name: 'MITRE ATLAS data release (case studies of real-world incidents; GitHub distribution)', category: 'other', official: false, tier: 4, basis: 'code:other',
    website: 'https://atlas.mitre.org/', data_url: ATLAS_POINTER, datasets: ['ai-security-incidents', RISK_LENS], connector: 'html_listing', collection: 'automatic', access: 'public', licence: 'Apache-2.0',
    terms_note: 'The ATLAS data repository is licensed under the Apache License 2.0 (LICENSE file read on 1 Dec 2026); raw.githubusercontent.com has no robots.txt (404).',
    access_note: 'Collected once a month inside the monthly update: the case studies of type "Incident" of the current release (exercises and research are left out); each becomes a candidate with the case study\'s own words, its references and techniques.',
    enabled: true, country: 'US', languages: ['en'], frequency_hours: 24 * 30 },
  { ...OBSV, id: GTIG_SOURCE, name: 'Google Threat Intelligence Group blog (Google Cloud): threat intelligence reports', category: 'company', official: false, tier: 3, basis: 'code:company',
    website: 'https://cloud.google.com/blog/topics/threat-intelligence', feed_url: 'https://cloudblog.withgoogle.com/topics/threat-intelligence/rss/', datasets: ['ai-security-incidents', RISK_LENS],
    connector: 'rss', collection: 'automatic', access: 'public', licence: null,
    terms_note: 'The feed answered 200 and robots.txt allows it (1 Dec 2026). Only post titles are quoted.',
    access_note: 'Collected once a month inside the monthly update: a post becomes a candidate only when its title matches the written rule for reports on misuse of AI (modules/datasets/ai-risk/collect.ts).',
    enabled: true, country: 'US', languages: ['en'], frequency_hours: 24 * 30 },
];

export interface RiskSourceLink { dataset: string; source: string; collect: boolean; note: string }
const NEWSROOM = (id: string, who: string): RiskSourceLink => ({ dataset: 'ai-security-incidents', source: id, collect: true, note: `official newsroom of ${who}: titles matching the written rule for reports on misuse of AI` });
export const RISK_SOURCE_LINKS: RiskSourceLink[] = [
  { dataset: 'ai-risk-register', source: RISK_CURATED_SOURCE, collect: true, note: 'curated statements of official assessments, re-checked word for word' },
  { dataset: 'ai-risk-assessments', source: RISK_CURATED_SOURCE, collect: true, note: 'curated official assessments, re-checked word for word' },
  { dataset: 'ai-security-incidents', source: RISK_CURATED_SOURCE, collect: true, note: 'curated government advisories, re-checked word for word' },
  { dataset: 'ai-security-incidents', source: ATLAS_SOURCE, collect: true, note: 'ATLAS case studies of type "Incident"' },
  { dataset: 'ai-security-incidents', source: GTIG_SOURCE, collect: true, note: 'Google Threat Intelligence Group: titles matching the misuse rule' },
  NEWSROOM('openai', 'OpenAI'), NEWSROOM('anthropic', 'Anthropic'), NEWSROOM('microsoft-ai', 'Microsoft'),
  // read by a person (registered already): leads and context
  { dataset: 'ai-security-incidents', source: 'int-mitre-atlas', collect: false, note: 'the ATLAS website: read by a person' },
  { dataset: 'ai-risk-assessments', source: 'int-ai-safety-report', collect: false, note: 'International AI Safety Report: new editions are added by a person' },
  { dataset: 'ai-risk-assessments', source: 'eu-enisa', collect: false, note: 'ENISA publications: read by a person' },
  { dataset: 'ai-risk-assessments', source: 'us-cisa-ai', collect: false, note: 'not collected: robots.txt refused' },
];
export const RISK_DATASETS = ['ai-risk-register', 'ai-security-incidents', 'ai-risk-assessments'] as const;

export async function linkRiskSources(db: Db, by = 'ai-risk sources') {
  let linked = 0;
  const missing: string[] = [];
  for (const l of RISK_SOURCE_LINKS) {
    const r = await db.query(`INSERT INTO obs_dataset_sources (dataset, source_id, role, collect, note, added_by) SELECT $1, id, 'official', $3, $4, $5 FROM src_sources WHERE id = $2
      ON CONFLICT (dataset, source_id) DO NOTHING RETURNING source_id`, [l.dataset, l.source, l.collect, l.note, by]);
    if (r.rows.length) linked++;
    else if (!(await db.query(`SELECT 1 FROM src_sources WHERE id = $1`, [l.source])).rows.length) missing.push(l.source);
  }
  for (const ds of RISK_DATASETS) await db.query(`UPDATE src_sources s SET datasets = ARRAY(SELECT DISTINCT x FROM unnest(s.datasets || ARRAY[$1]) x ORDER BY 1)
    WHERE s.id IN (SELECT source_id FROM obs_dataset_sources WHERE dataset = $1) AND NOT ($1 = ANY(s.datasets))`, [ds]);
  return { linked, missing };
}

/** The sources a monthly run collects for the three record types (one job per source). */
export async function riskSourcesToCollect(db: Db) {
  return (await db.query<{ id: string }>(`SELECT DISTINCT s.id FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id
    WHERE l.dataset = ANY($1::text[]) AND l.collect AND s.enabled AND s.access IN ('public','free_registration') AND s.auth_secret_name IS NULL ORDER BY s.id`, [[...RISK_DATASETS]])).rows.map((r) => r.id);
}
