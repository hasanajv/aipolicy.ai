// The sources of each intelligence observatory (WP3.2; docs/OBSERVATORIES.md §6): the free official and primary sources it
// relies on, ALREADY in the registry or defined in modules/sources/code-sources.ts. Linked through obs_dataset_sources with
// the observatory's ds_datasets id (collect = false: an observatory collects nothing itself — its new records are
// collected by AI Models and Research Publications, and its other records by the databases it draws from), so that
// sources-sync lists the observatory among the datasets of each source and the observatory's Sources tab shows them.
import type { Db } from '../../db.js';
import { INTEL_OBSERVATORIES } from './definitions.js';
import type { ObservatoryKey } from './taxonomy.js';

export interface LensSource { id: string; role: 'official' | 'secondary' | 'discovery'; note: string }
const S = (id: string, role: LensSource['role'], note: string): LensSource => ({ id, role, note });

export const OBSERVATORY_SOURCES: Record<ObservatoryKey, LensSource[]> = {
  'frontier-ai': [
    S('int-huggingface-hub-models', 'official', 'AI Models collector: official developer organisations (monthly)'),
    ...['openai', 'anthropic', 'google-deepmind', 'google-ai', 'meta-ai', 'microsoft-ai', 'mistral', 'qwen', 'deepseek', 'xai', 'cohere', 'aleph-alpha', 'nvidia', 'apple-ml', 'ibm', 'aws-ml']
      .map((id) => S(id, 'official', 'developer newsroom: AI Models collector, model announcements (monthly)')),
    // deep research round 2 (8 Dec 2026): developers' own release notes and newsrooms read by a person (search rules OBS-9..OBS-11)
    ...['us-microsoft-ai-news', 'us-xai-api-release-notes', 'cn-deepseek-api-news', 'ca-cohere-changelog', 'cn-zai-release-notes', 'cn-qwen-github', 'us-amazon-news', 'us-aws-whats-new', 'us-meta-newsroom']
      .map((id) => S(id, 'official', 'developer\'s own release notes or newsroom: model releases and updates (search rules OBS-9..OBS-11, read by a person)')),
    S('gb-aisi-evaluations', 'official', 'evaluations of named models (Evaluations)'), S('us-nist-caissi-evaluations', 'official', 'evaluations of named models (Evaluations)'),
    S('int-openalex-api', 'discovery', 'Research Publications collector (monthly)'), S('int-arxiv-rss', 'discovery', 'Research Publications collector (monthly)'),
    S('epoch-ai', 'secondary', 'research institute feed (newsroom)'), S('int-epoch-ai-data', 'secondary', 'compilation: a lead, never a source of a record'),
    S('int-commercial-model-intelligence', 'secondary', 'not collected: paid access'),
  ],
  'ai-safety': [
    S('gb-aisi-evaluations', 'official', 'UK AI Security Institute (Evaluations)'), S('us-nist-caissi-evaluations', 'official', 'NIST CAISSI (Evaluations)'),
    S('eu-ai-office', 'official', 'European AI Office (codes of practice, guidance)'), S('jp-aisi', 'official', 'Japan AI Safety Institute'), S('ca-caisi', 'official', 'Canadian AI Safety Institute (read by a person)'),
    S('us-nist-ai-rmf', 'official', 'NIST AI Risk Management Framework (Standards Implementation)'), S('int-ai-safety-report', 'secondary', 'International AI Safety Report (read by a person)'),
    S('gb-aisi-research', 'official', 'UK AISI research and blog lists (search rule OBS-6, read by a person)'), S('eu-dsm-ai-news', 'official', 'AI Office calls and workshops (OBS-4)'),
    // deep research round 2 (8 Dec 2026): official safety pages read by a person (search rules OBS-12..OBS-14)
    S('us-nist-caissi-research-blog', 'official', 'NIST CAISSI research blog and news (OBS-13, read by a person)'), S('gb-ncsc-ai', 'official', 'UK NCSC on frontier AI and cyber defence (OBS-12, read by a person)'),
    S('gb-govuk-ai-publications', 'official', 'UK government safety and security measures, agreements and joint statements (OBS-14)'), S('sg-aisi-resources', 'official', 'Singapore AISI and International Network documents (OBS-14, read by a person)'),
    ...['openai', 'anthropic', 'google-deepmind'].map((id) => S(id, 'official', 'developer newsroom: safety frameworks and safety posts (search rule OBS-6, read by a person)')),
    S('govai', 'secondary', 'research institute feed'), S('fli', 'secondary', 'civil-society feed'), S('partnership-ai', 'secondary', 'civil-society feed'), S('stanford-hai', 'secondary', 'research institute feed'),
    S('int-openalex-api', 'discovery', 'Research Publications collector (monthly)'), S('int-arxiv-rss', 'discovery', 'Research Publications collector (monthly)'),
  ],
  'ai-risk': [
    S('aiid', 'secondary', 'AI Incident Database (Incident Map intake: leads to primary sources)'), S('oecd-aim', 'secondary', 'OECD AI Incidents Monitor (leads to primary sources)'),
    S('int-mitre-atlas', 'secondary', 'attacks on AI systems (read by a person)'), S('us-cisa-ai', 'official', 'not collected: robots.txt refused'), S('eu-enisa', 'official', 'ENISA publications (read by a person)'),
    S('int-ai-safety-report', 'secondary', 'International AI Safety Report (read by a person)'),
    S('gb-aisi-research', 'official', 'UK AISI assessments and incident reports (search rule OBS-6, read by a person)'),
    S('gb-ncsc-ai', 'official', 'UK NCSC assessments of AI-enabled cyber threats (OBS-12, read by a person)'), S('us-nist-caissi-research-blog', 'official', 'NIST CAISSI research on agent security and evaluation (OBS-13, read by a person)'),
    S('gb-govuk-ai-publications', 'official', 'UK government-commissioned risk and evidence reviews (OBS-14)'),
    S('int-openalex-api', 'discovery', 'Research Publications collector (monthly)'), S('int-arxiv-rss', 'discovery', 'Research Publications collector (monthly)'),
  ],
  'ai-geopolitics': [
    S('us-federal-register', 'official', 'Federal Register API: presidential documents, proposed rules and notices with an open comment date naming AI or "super intelligence" (search rule OBS-3)'),
    S('us-govinfo-federal-register', 'official', 'official gazette copies of the documents found through the API (OBS-3)'),
    S('eu-dsm-consultations', 'official', 'Commission consultations on AI (OBS-4)'), S('eu-dsm-ai-news', 'official', 'AI Act application dates (OBS-4)'),
    S('gb-govuk-ai-consultations', 'official', 'UK consultations naming AI (OBS-5)'), S('gb-govuk-ai-publications', 'official', 'UK publications on AI (OBS-5)'),
    S('oecd-ai-policy-navigator', 'secondary', 'OECD.AI national policies (Law & Standards)'), S('oecd-stip-compass', 'secondary', 'EC-OECD STIP Compass (Law & Standards)'), S('oecd-ai', 'secondary', 'OECD.AI news'),
    S('us-federal-register-bis', 'official', 'not collected: robots.txt refused'), S('us-bis', 'official', 'export controls (read by a person)'), S('eu-chips-act', 'official', 'EU semiconductor policy (read by a person)'),
    S('eu-ai-office', 'official', 'European AI Office'), S('un-ai-governance', 'secondary', 'not collected: refused automated access'), S('cset', 'secondary', 'research institute feed (security and emerging technology)'),
    S('int-openalex-api', 'discovery', 'Research Publications collector (monthly)'),
    // deep research round 2, AI Policy Pipeline (8 Dec 2026): parliaments, governments and international bodies read by a person (OBS-15..OBS-17)
    ...['gb-parliament-bills-api', 'ie-oireachtas', 'ca-parliament', 'br-camara-proposicoes', 'lu-chd-dossiers', 'no-stortinget-open-data']
      .map((id) => S(id, 'official', 'parliament\'s own bill records: stages and scheduled dates of AI bills (search rule OBS-15, read by a person)')),
    ...['ca-ised', 'ca-consulting-with-canadians', 'au-ag-consultations', 'ke-mict', 'ch-federal-council', 'jp-cao-ai', 'vn-most-english', 'eg-mcit']
      .map((id) => S(id, 'official', 'government\'s own consultations, strategies and agreements on AI (search rule OBS-16, read by a person)')),
    ...['int-un-global-dialogue-ai', 'int-itu-media-centre', 'int-apec-ministerial-statements', 'int-g20-presidency-site']
      .map((id) => S(id, 'official', 'international body\'s own meeting, consultation and statement pages (search rule OBS-17, read by a person)')),
  ],
  'ai-socioeconomic': [
    S('int-pew-ai-topic', 'secondary', 'Pew Research Center surveys on AI (OBS-7, read by a person)'), S('gb-ons-bics-ai', 'official', 'ONS: AI use by UK businesses (OBS-7)'),
    S('us-federal-register', 'official', 'statistical agencies\' information collections naming AI (OBS-3)'), S('gb-govuk-ai-publications', 'official', 'UK official statistics on the AI sector (OBS-7)'),
    S('eu-eurostat-isoc-eb-ai', 'official', 'Eurostat: AI use in enterprises (read by a person until an indicator is approved)'), S('int-ilo-ai-work', 'secondary', 'ILO research on AI and work (read by a person)'),
    S('oecd-opsi-case-study-library', 'secondary', 'public-sector innovation cases'), S('brookings-ai', 'secondary', 'research institute feed'), S('data-society', 'secondary', 'research institute feed'),
    S('ada-lovelace', 'secondary', 'research institute feed'), S('ai-now', 'secondary', 'research institute feed'), S('ria', 'secondary', 'research institute feed'),
    S('int-ssrn', 'secondary', 'not collected: refused automated access'), S('int-openalex-api', 'discovery', 'Research Publications collector (monthly)'),
    // deep research round 2, AI & Society (8 Dec 2026): statistics offices and survey bodies read by a person (OBS-18..OBS-20)
    S('gb-ons-ai-articles', 'official', 'ONS opinion bulletins, AI thematic account and data centres methodologies (search rule OBS-18, read by a person)'),
    ...['us-census-btos', 'de-destatis-ai-enterprises', 'au-abs-business-characteristics']
      .map((id) => S(id, 'official', 'statistics office\'s own AI-use releases (search rule OBS-19, read by a person)')),
    S('us-gallup-ai', 'secondary', 'Gallup surveys on AI (search rule OBS-20, read by a person)'),
  ],
  'ai-research': [
    S('int-openalex-api', 'discovery', 'Research Publications collector (monthly)'), S('int-arxiv-rss', 'discovery', 'Research Publications collector (monthly)'),
    S('int-arxiv-api', 'discovery', 'not collected: robots.txt'), S('int-crossref-api', 'discovery', 'DOI checks (read by a person)'), S('int-dblp', 'discovery', 'conference papers (read by a person)'),
    S('int-semantic-scholar-api', 'discovery', 'not collected: licence agreement not accepted'), S('int-ssrn', 'secondary', 'not collected: refused automated access'),
    S('int-commercial-citation-indexes', 'secondary', 'not collected: paid access'),
    S('stanford-hai', 'secondary', 'research institute feed'), S('govai', 'secondary', 'research institute feed'), S('cset', 'secondary', 'research institute feed'),
  ],
};

/** Link every observatory's sources that exist in the registry (idempotent; a person's later change is kept). */
export async function linkObservatorySources(db: Db, by = 'observatory sources') {
  const out: Record<string, { linked: number; total: number; missing: string[] }> = {};
  for (const o of INTEL_OBSERVATORIES) {
    let linked = 0;
    const missing: string[] = [];
    for (const s of OBSERVATORY_SOURCES[o.slug]) {
      const r = await db.query(`INSERT INTO obs_dataset_sources (dataset, source_id, role, collect, note, added_by) SELECT $1, id, $3, false, $4, $5 FROM src_sources WHERE id = $2
        ON CONFLICT (dataset, source_id) DO NOTHING RETURNING source_id`, [o.id, s.id, s.role, s.note, by]);
      if (r.rows.length) linked++;
      else if (!(await db.query(`SELECT 1 FROM src_sources WHERE id = $1`, [s.id])).rows.length) missing.push(s.id);
    }
    await db.query(`UPDATE src_sources s SET datasets = ARRAY(SELECT DISTINCT x FROM unnest(s.datasets || ARRAY[$1::text]) x ORDER BY 1)
      WHERE s.id IN (SELECT source_id FROM obs_dataset_sources WHERE dataset = $1) AND NOT ($1 = ANY(s.datasets))`, [o.id]);
    out[o.slug] = { linked, total: (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM obs_dataset_sources WHERE dataset = $1`, [o.id])).rows[0]!.n, missing };
  }
  return out;
}
