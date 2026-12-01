// Sources of Research Publications (WP3.2; docs/OBSERVATORIES.md §6). Free sources only (owner's rule, 18 Nov 2026); the
// rows are defined in modules/sources/code-sources.ts (registered by sources-sync) and linked to the dataset here.
//   collect: true   read by this dataset's collector (collect.ts) — ONLY inside the monthly cycle (mode B)
//   collect: false  read by a person, or not collected (robots.txt, terms, paid)
// The OpenAlex queries are the dataset's written selection rules: one or more per observatory, publications of the period
// since the last collection, newest first (never by relevance or citations). Each query names the topic codes it serves.
import type { Db } from '../../../db.js';

export interface PublicationSource { id: string; role: 'discovery' | 'secondary' | 'official'; collect: boolean; note?: string }
export const PUBLICATION_SOURCES: PublicationSource[] = [
  { id: 'int-openalex-api', role: 'discovery', collect: true, note: 'written topic queries (OPENALEX_QUERIES); metadata CC0; free daily allowance, capped per cycle' },
  { id: 'int-arxiv-rss', role: 'discovery', collect: true, note: 'listing feeds of cs.AI, cs.CL, cs.LG, cs.CY; keyword rules of the taxonomy; metadata CC0' },
  { id: 'int-arxiv-api', role: 'discovery', collect: false, note: 'not collected: robots.txt disallows the API (30 Nov 2026)' },
  { id: 'int-crossref-api', role: 'discovery', collect: false, note: 'DOI checks by a person' },
  { id: 'int-dblp', role: 'discovery', collect: false, note: 'conference papers, read by a person' },
  { id: 'int-semantic-scholar-api', role: 'discovery', collect: false, note: 'not collected: licence agreement not accepted' },
  { id: 'int-ssrn', role: 'secondary', collect: false, note: 'not collected: refused automated access' },
  { id: 'int-commercial-citation-indexes', role: 'secondary', collect: false, note: 'not collected: paid access' },
];

/** The written OpenAlex queries: a search over title and abstract, and the observatories they serve. */
export interface OpenAlexQuery { id: string; search: string; observatory: string }
export const OPENALEX_QUERIES: OpenAlexQuery[] = [
  { id: 'safety-alignment', search: '"AI alignment" OR "AI safety" OR "large language model alignment"', observatory: 'ai-safety' },
  { id: 'safety-interpretability', search: '"mechanistic interpretability" OR "interpretability of language models"', observatory: 'ai-safety' },
  { id: 'safety-evaluation', search: '"red teaming" OR "dangerous capability evaluation" OR "jailbreak"', observatory: 'ai-safety' },
  { id: 'risk-general', search: '"AI risk" OR "risks of artificial intelligence" OR "AI incidents"', observatory: 'ai-risk' },
  { id: 'risk-misinformation', search: '"deepfake" OR "AI-generated misinformation" OR "AI disinformation"', observatory: 'ai-risk' },
  { id: 'geo-strategy', search: '"AI geopolitics" OR "national AI strategy" OR "AI export controls" OR "semiconductor export controls"', observatory: 'ai-geopolitics' },
  { id: 'socio-labour', search: '"artificial intelligence" AND ("labor market" OR "labour market" OR employment OR productivity)', observatory: 'ai-socioeconomic' },
  { id: 'socio-public', search: '"artificial intelligence" AND ("public administration" OR "welfare" OR "public services")', observatory: 'ai-socioeconomic' },
  { id: 'frontier-models', search: '"foundation model" OR "frontier AI" OR "large language model benchmark"', observatory: 'frontier-ai' },
  { id: 'governance-policy', search: '"AI governance" OR "AI regulation" OR "AI policy"', observatory: 'ai-research' },
];

/** arXiv listing items are kept only when their title or abstract matches one of these topics (taxonomy.ts): the topics
 *  whose keyword rules are specific to the observatories' subjects. Broad rules (robustness, bias, benchmarks, compute …)
 *  would admit most of the field (a day of cs.AI lists about 400 papers), so they classify a kept item but never admit one. */
export const ARXIV_ADMITTING_TOPICS = ['alignment', 'safety_research', 'interpretability', 'evaluation_methods', 'control_oversight', 'human_supervision', 'agentic_risks', 'safety_frameworks',
  'systemic_risk', 'bio_chem_misuse', 'misinformation_manipulation', 'power_concentration', 'critical_infrastructure', 'us_china_competition', 'export_controls', 'ai_diplomacy',
  'national_strategies', 'employment', 'labour_markets', 'inequality', 'welfare_state', 'public_administration', 'social_protection', 'political_societal'];
/** At most this many arXiv candidates per collection (newest first in the feed order); the rest wait for a person's search. */
export const ARXIV_MAX_CANDIDATES = 60;

/** Link the dataset's sources that exist in the registry (idempotent; a person's later change of `collect` is kept). */
export async function linkPublicationSources(db: Db, by = 'research-publications sources') {
  let linked = 0;
  const missing: string[] = [];
  for (const s of PUBLICATION_SOURCES) {
    const r = await db.query(`INSERT INTO obs_dataset_sources (dataset, source_id, role, collect, note, added_by) SELECT 'research-publications', id, $2, $3, $4, $5 FROM src_sources WHERE id = $1
      ON CONFLICT (dataset, source_id) DO NOTHING RETURNING source_id`, [s.id, s.role, s.collect, s.note ?? null, by]);
    if (r.rows.length) linked++;
    else if (!(await db.query(`SELECT 1 FROM src_sources WHERE id = $1`, [s.id])).rows.length) missing.push(s.id);
  }
  const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM obs_dataset_sources WHERE dataset = 'research-publications'`)).rows[0]!.n;
  return { linked, total, missing };
}
