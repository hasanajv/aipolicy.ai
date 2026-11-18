// Vocabularies and the fixed mapping rules of documents, passages and claims (M1.8; docs/ENTITIES-AND-EVIDENCE.md §4).
// Each rule maps a value an existing table records onto one verification dimension of data-architecture.md §6.1. The
// rules are data so that the sync (SQL CASE expressions), the admin and the tests use the same table. A value that no
// rule covers maps to NULL ("not recorded"), never to a guess.

export const METHODS = {
  source_field: 'Copied from a field of the source', keyword_rule: 'Derived by a fixed rule (keyword rule or program comparison)', ai: 'AI-assisted extraction or assessment',
  human: 'Entered or assessed by a person', imported_snapshot: 'Imported from a research snapshot (the producing method is not recorded on the row)',
} as const;
export const COLLECTION = { register_dataset: 'Register dataset file or page', snapshot_citation: 'Cited by a research snapshot', verification_check: 'Retrieved by the verification engine', crawler: 'Retrieved by the crawler', manual: 'Added by hand', connector: 'Retrieved by a connector (raw storage, M4.4)' } as const;
export const RETRIEVAL_STATE = { retrieved: 'Retrieved at least once', retrieval_failed: 'Retrieval attempted, never succeeded', cited_not_retrieved: 'Cited, never retrieved by the platform' } as const;

export const DIMENSIONS = {
  source_accessibility: { retrieved: 'Retrieved', blocked: 'Blocked (robots.txt, 401/403, challenge, paywall)', broken: 'Broken (404/410)', error: 'Error', not_attempted: 'Not attempted', not_collected_paid: 'Not collected: paid access' },
  source_authority: { tier1_official_primary: 'Tier 1 · official primary', tier2_igo: 'Tier 2 · intergovernmental or standards body', tier3_reputable_secondary: 'Tier 3 · reputable secondary', tier4_other: 'Tier 4 · other' },
  retrieval: { retrieved_and_read: 'Retrieved and read', retrieved_not_readable: 'Retrieved, no readable text', retrieved_not_assessed: 'Retrieved, not assessed', not_retrieved: 'Not retrieved' },
  claim_support: { supported: 'Supported', partly_supported: 'Partly supported', not_stated: 'Not stated in the source', contradicted: 'Contradicted', not_assessed: 'Not assessed' },
  classification_confidence: { stated_by_source: 'Stated by the source', extracted: 'Extracted', keyword_rule: 'Keyword rule', ai_suggested: 'AI-suggested', human_confirmed: 'Confirmed by a person', not_coded: 'Not coded' },
  human_review: { individually_reviewed: 'Reviewed individually by a person', bulk_published_no_individual_review: 'Bulk-published, not individually reviewed', not_reviewed: 'Not reviewed', rejected: 'Rejected' },
} as const;

/** Hub grade (A–E) → the platform authority tier (docs/SOURCE-REGISTRY.md §4). */
export const GRADE_TIER: Record<string, string> = { A: 'tier1_official_primary', B: 'tier2_igo', C: 'tier3_reputable_secondary', D: 'tier3_reputable_secondary', E: 'tier4_other' };
/** intel_source_checks.source_tier and src_sources.authority_tier (1–4) → tier label. */
export const TIER: Record<string, string> = { 1: 'tier1_official_primary', 2: 'tier2_igo', 3: 'tier3_reputable_secondary', 4: 'tier4_other' };
/** intel_source_checks.access → source_accessibility. */
export const CHECK_ACCESS: Record<string, string> = { ok: 'retrieved', blocked_robots: 'blocked', challenge: 'blocked', blocked_access: 'blocked', login: 'blocked', paywall: 'blocked', not_found: 'broken', error: 'error', timeout: 'error' };
/** intel_source_checks.outcome (the check of the record as a whole) → claim_support. Access failures were not assessed. */
export const CHECK_OUTCOME: Record<string, string> = { supports: 'supported', partly_supports: 'partly_supported', does_not_support: 'not_stated', contradicts: 'contradicted',
  retrieved_not_assessed: 'not_assessed', access_blocked: 'not_assessed', error: 'not_assessed', broken_link: 'not_assessed' };
/** intel_source_checks.claims[].verdict → claim_support. */
export const CLAIM_VERDICT: Record<string, string> = { supported: 'supported', partly_supported: 'partly_supported', not_stated: 'not_stated', contradicted: 'contradicted' };
/** algo_systems.*_basis → extraction method and classification_confidence. */
export const REGISTER_BASIS: Record<string, { method: string; confidence: string }> = {
  source_field: { method: 'source_field', confidence: 'stated_by_source' }, rule: { method: 'keyword_rule', confidence: 'keyword_rule' },
  extracted: { method: 'source_field', confidence: 'extracted' }, ai_suggested: { method: 'ai', confidence: 'ai_suggested' }, human_confirmed: { method: 'human', confidence: 'human_confirmed' },
};
export const REGISTER_CODED_FIELDS = [['policy_area', 'policy_area_basis'], ['function', 'function_basis'], ['technology', 'technology_basis'], ['automation_level', 'automation_basis']] as const;

/** A bulk publication or import is never a person's review: verified_by values that name a snapshot, an import or a publication run. */
export const BULK_ACTOR_SQL = (col: string) => `(${col} ILIKE 'snapshot%' OR ${col} ILIKE 'import%' OR ${col} ILIKE '%publication')`;

const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;
/** SQL `CASE expr WHEN k THEN v … ELSE else END` from a mapping table. */
export function caseSql(expr: string, map: Record<string, string>, otherwise = 'NULL'): string {
  return `CASE ${expr} ${Object.entries(map).map(([k, v]) => `WHEN ${lit(k)} THEN ${lit(v)}`).join(' ')} ELSE ${otherwise} END`;
}

/** Text compared for the quotation check: lower case, typographic quotes and dashes plain, whitespace collapsed. */
export function normaliseForQuote(s: string): string {
  return s.normalize('NFKC').replace(/[‘’‛′]/g, "'").replace(/[“”‟″]/g, '"').replace(/[‐-―−]/g, '-')
    .replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Where a quotation is in a text: exact, else with any run of whitespace matching any other. null when not found. */
export function locateQuote(text: string, quote: string): { start: number; end: number; how: 'program:exact' | 'program:whitespace' } | null {
  const q = quote.trim();
  if (!q) return null;
  const i = text.indexOf(q);
  if (i >= 0) return { start: i, end: i + q.length, how: 'program:exact' };
  const words = q.split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!words.length || words.length > 400) return null;
  const m = new RegExp(words.join('\\s+')).exec(text);
  return m ? { start: m.index, end: m.index + m[0].length, how: 'program:whitespace' } : null;
}
