// Sources of the Rules in Practice Tracker (Governance Implementation, Standards Implementation and Duties on the state).
// Phase 3 research, batch 1 (7 Dec 2026): the official sources the research read for acts of implementation, linked to the
// tracker so the monthly research run reads them (api/data/research-2026-12/p3-rules-in-practice/SEARCH-RULES.md,
// RIP-1..RIP-7). Sources already in the registry are linked here, not copied; new ones are defined in
// modules/sources/code-sources.ts (registered by sources-sync). Duties on the state keep their own declared search places
// (sd_search_places) for the absence rule; this list is where the research looks for NEW acts and new duties.
// Everything is read by a person (collect: false) until a connector configuration has been set and tested.
import type { Db } from '../../../db.js';

export interface PracticeSource { id: string; role: 'official' | 'discovery'; collect: boolean; note?: string }
export const RULES_IN_PRACTICE_SOURCES: PracticeSource[] = [
  // European Union (RIP-1, RIP-2)
  { id: 'eu-ai-office', role: 'official', collect: false, note: 'Commission AI pages: AI Board, Scientific Panel, Advisory Forum, AI Office notices' },
  { id: 'eu-digital-library', role: 'official', collect: false, note: 'Commission library: guidelines, implementing acts, consultations (read back to the end of September 2026 on 7 Dec 2026)' },
  { id: 'eu-ai-policy', role: 'official', collect: false, note: 'Commission AI policy pages' },
  { id: 'eu-ec-ai-act-standardisation', role: 'official', collect: false, note: 'harmonised standards referenced in the Official Journal' },
  // United States (RIP-3, RIP-4)
  { id: 'us-federal-register', role: 'official', collect: false, note: 'API search for rules and presidential documents naming "artificial intelligence" (and, per EO 14434, "Super Intelligence" / "SI")' },
  { id: 'us-govinfo-federal-register', role: 'official', collect: false, note: 'Federal Register PDFs of the documents found through the API' },
  { id: 'us-presidential-actions', role: 'official', collect: false, note: 'executive orders and memoranda (declared place for submissions to the President)' },
  { id: 'us-omb-memoranda', role: 'official', collect: false },
  { id: 'us-ca-governor-news', role: 'official', collect: false, note: 'California executive orders (N-9-26) and their deliveries' },
  { id: 'us-ca-leginfo', role: 'official', collect: false, note: 'refused automated requests on 7 Dec 2026 (HTTP 403): read by a person' },
  { id: 'us-ca-assembly-privacy-committee', role: 'official', collect: false },
  // United Kingdom (RIP-5)
  { id: 'gb-govuk-ai-publications', role: 'official', collect: false },
  { id: 'uk-dsit', role: 'official', collect: false },
  // Asia-Pacific (RIP-6)
  { id: 'jp-cao-ai', role: 'official', collect: false, note: 'Cabinet Office: AI Strategy Headquarters page (www8.cao.go.jp/cstp/ai/ai_hq/ai_hq.html), AI Basic Plan and guidelines' },
  { id: 'kr-msit-press', role: 'official', collect: false, note: 'press list loaded by a script, unreadable by a plain request on 7 Dec 2026: read by a person' },
  // Deep research round 2 (8 Dec 2026; search rules RIP-8..RIP-10): new sources (code-sources.ts) and registered ones now read
  { id: 'eu-ai-act-service-desk', role: 'official', collect: false, note: 'AI Act timeline and national resources (RIP-8)' },
  { id: 'eu-publications-cellar-legal-texts', role: 'official', collect: false, note: 'Official Journal acts amending or implementing the AI Act, read at the Publications Office when EUR-Lex refuses (RIP-8)' },
  { id: 'us-doj-ag-memoranda', role: 'official', collect: false, note: 'Attorney General deliveries under executive orders (RIP-3)' },
  { id: 'us-co-ag-news', role: 'official', collect: false, note: 'coag.gov/ai/: Colorado AI Act and Chatbot Safety Act rule-making pages (RIP-9)' },
  { id: 'us-ca-cppa-regulations', role: 'official', collect: false, note: 'CPPA rule-makings (RIP-9)' },
  { id: 'us-tx-dir-public-sector-ai', role: 'official', collect: false, note: 'Texas DIR AI programmes (RIP-9)' },
  { id: 'us-tx-legislature-online', role: 'official', collect: false, note: 'enrolled Texas bill texts (RIP-9)' },
  { id: 'gb-legislation-ukpga-feed', role: 'official', collect: false, note: 'sections of UK Acts that set reporting duties on the state (Data (Use and Access) Act 2025 ss. 135-137) (RIP-10)' },
];

/** Link the tracker's sources that exist in the registry (idempotent; a person's later change of `collect` is kept). */
export async function linkRulesInPracticeSources(db: Db, by = 'rules in practice sources') {
  let linked = 0;
  const missing: string[] = [];
  for (const s of RULES_IN_PRACTICE_SOURCES) {
    const r = await db.query(`INSERT INTO obs_dataset_sources (dataset, source_id, role, collect, note, added_by) SELECT 'governance-implementation', id, $2, $3, $4, $5 FROM src_sources WHERE id = $1
      ON CONFLICT (dataset, source_id) DO NOTHING RETURNING source_id`, [s.id, s.role, s.collect, s.note ?? null, by]);
    if (r.rows.length) linked++;
    else if (!(await db.query(`SELECT 1 FROM src_sources WHERE id = $1`, [s.id])).rows.length) missing.push(s.id);
  }
  await db.query(`UPDATE src_sources s SET datasets = ARRAY(SELECT DISTINCT x FROM unnest(s.datasets || ARRAY['governance-implementation']) x ORDER BY 1)
    WHERE s.id IN (SELECT source_id FROM obs_dataset_sources WHERE dataset = 'governance-implementation') AND NOT ('governance-implementation' = ANY(s.datasets))`);
  const total = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM obs_dataset_sources WHERE dataset = 'governance-implementation'`)).rows[0]!.n);
  return { linked, total, missing };
}
