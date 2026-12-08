// Vocabularies of the central source registry (M1.5/M1.6; docs/SOURCE-REGISTRY.md) and the mapping of the four
// existing reliability scales onto the one platform scale (data-architecture.md §6.2).
//
// The platform scale, `authority_tier`, is the verification engine's existing host-based tier (intel/verify.ts
// tierOfLink): 1 official primary · 2 intergovernmental / standards body · 3 reputable secondary · 4 other.
// The existing labels are KEPT, verbatim and with their meaning unchanged, in `native_labels`:
//   news_sources.tier (1–3)          drives news ranking; unchanged
//   news_sources.grade (A–E)         Hub grade of a source; unchanged
//   algo_sources.kind                Register kind of record; unchanged
//   im_cases.evidence_grade (A–C)    grades a CASE's evidence base, not a source: not mapped onto sources at all
// The tier is derived from them by the fixed rules below; a person can override it in the registry (then
// `authority_basis = 'manual'`), which never changes a native label.

export const CATEGORIES = {
  government: 'Government or ministry', regulator: 'Regulator or supervisory authority', parliament: 'Parliament', court: 'Court or tribunal',
  gazette: 'Official journal or gazette', register: 'Official register or inventory', procurement_portal: 'Procurement portal', standards_body: 'Standards body',
  igo: 'Intergovernmental organisation', research: 'Research institution or academic', civil_society: 'Civil society organisation', media: 'News media',
  specialist: 'Specialist publication', wire: 'News agency', company: 'Company', search_index: 'Search index', internal: 'aipolicy (internal)', other: 'Other',
} as const;
export type Category = keyof typeof CATEGORIES;
export const OFFICIAL_CATEGORIES: Category[] = ['government', 'regulator', 'parliament', 'court', 'gazette', 'register', 'procurement_portal'];

export const CONNECTORS = {
  rss: 'RSS or Atom feed', api_json: 'JSON API', api_xml: 'XML API', csv: 'CSV file', xlsx: 'Excel file', json: 'JSON data file', xml: 'XML data file',
  html_page: 'Web page', html_listing: 'Web page listing', sitemap: 'Sitemap', pdf: 'PDF document', pdf_index: 'Index of PDF documents', search_api: 'Search API',
  socrata: 'Socrata open-data API', ckan: 'CKAN open-data API', gov_uk_search: 'GOV.UK search API', browser: 'Browser (pages that need one)', manual: 'Manual (no automatic collection)',
} as const;
/** Whether a copy of a source's documents may be kept (M4.4; modules/documents/store.ts storagePolicy). */
export const RAW_STORAGE = {
  auto: 'Decided by the licence and terms fields (unknown: metadata and checksum only)',
  permitted: 'Copies permitted (the terms that allow it are recorded in the terms note)',
  metadata_only: 'Never keep a copy: metadata and checksum only',
} as const;
export type Connector = keyof typeof CONNECTORS;

/** How a source may be collected. Every not_collected_* value means: never fetched automatically. */
export const ACCESS = {
  public: 'Public',
  free_registration: 'Public, free registration or free key (created by the owner)',
  not_collected_paid: 'Not collected: paid access',
  not_collected_terms: 'Not collected: licence or terms of use',
  not_collected_robots: 'Not collected: refused automated access (robots.txt or access denied)',
  not_collected_login: 'Not collected: requires a login',
  not_collected_technical: 'Not collected: not available or not machine-readable',
  not_collected_scope: 'Not collected: out of scope or listed for reference only',
} as const;
export type Access = keyof typeof ACCESS;
export const collectable = (a: string) => a === 'public' || a === 'free_registration';

export const TIERS = {
  1: 'Official primary source (government, regulator, parliament, court, gazette, official register)',
  2: 'Intergovernmental organisation or standards body',
  3: 'Reputable secondary source (news agency, established media, research, civil society)',
  4: 'Other (specialist or discovery source, company, search index, non-official compilation)',
} as const;

export const COLLECTION = { automatic: 'Collected automatically', manual: 'Carried forward, collected by hand or read in a research run', none: 'Not collected' } as const;

/** Dataset ids (ds_datasets) a source can feed. */
export const SOURCE_DATASETS = ['news', 'law-and-standards', 'algorithm-register', 'incident-map', 'bias-registry', 'impact-assessments',
  'evaluations', 'enforcement', 'accountability', 'governance-implementation', 'standards-implementation',
  // aipolicy 2.0 Phase 3: the two record datasets of the observatories and the six intelligence observatories (migration 290)
  'ai-models', 'research-publications', 'frontier-ai-observatory', 'ai-safety-observatory', 'ai-risk-observatory', 'ai-geopolitics-observatory',
  'ai-socioeconomic-observatory', 'ai-research-observatory'] as const;

// ------------------------------------------------------------------ mappings from the native scales

/** news_sources.category → registry category. */
export function categoryOfNews(c: string | null | undefined): Category {
  switch (c) {
    case 'multilateral': return 'igo';
    case 'standards': return 'standards_body';
    case 'search': return 'search_index';
    case 'hub': return 'internal';
    case 'government': case 'regulator': case 'parliament': case 'court': case 'gazette': case 'media': case 'specialist': case 'wire':
    case 'company': case 'research': case 'civil_society': return c;
    default: return 'other';
  }
}

/** Hub grade A–E → tier (data-architecture §6.2: A→1, B→2, C/D→3, E→4). */
export const tierOfGrade = (g: string | null | undefined): 1 | 2 | 3 | 4 | null =>
  g === 'A' ? 1 : g === 'B' ? 2 : g === 'C' || g === 'D' ? 3 : g === 'E' ? 4 : null;

/** Registry category → tier (host-independent default; news: official → 1, wires and established media → 3, specialist/discovery → 4). */
export function tierOfCategory(c: Category): 1 | 2 | 3 | 4 {
  if (OFFICIAL_CATEGORIES.includes(c)) return 1;
  if (c === 'igo' || c === 'standards_body') return 2;
  if (c === 'wire' || c === 'media' || c === 'research' || c === 'civil_society') return 3;
  return 4;
}

/** A news_sources row → tier and the rule that gave it. The Hub grade, when the Hub set one, decides; otherwise the category. */
export function tierOfNewsSource(s: { category?: string | null; grade?: string | null; tier?: number | null }): { tier: 1 | 2 | 3 | 4; basis: string } {
  const cat = categoryOfNews(s.category);
  const g = tierOfGrade(s.grade);
  // A discovery search (category search) is a search index whatever grade it carries.
  if (g && cat !== 'search_index' && cat !== 'internal') return { tier: g, basis: `hub.grade:${s.grade}` };
  return { tier: tierOfCategory(cat), basis: `news.category:${s.category ?? 'none'}` };
}

/** algo_sources.kind → category and tier (data-architecture §6.2). */
export function ofRegisterKind(kind: string): { category: Category; tier: 1 | 2 | 3 | 4; official: boolean } {
  switch (kind) {
    case 'official_register': return { category: 'register', tier: 1, official: true };
    case 'official_survey': return { category: 'government', tier: 1, official: true };
    case 'oversight_compendium': return { category: 'government', tier: 2, official: true };   // "1 or 2 per publisher": 2 until a person confirms
    case 'research_compilation': case 'academic_repository': return { category: 'research', tier: 3, official: false };
    case 'non_official_open_database': return { category: 'civil_society', tier: 3, official: false };
    case 'commercial_ai_category': return { category: 'company', tier: 4, official: false };
    default: return { category: 'other', tier: 4, official: false };
  }
}

/** Incident Map intake feed (im_feeds has no category) → category from its publisher. Feeds are regulator/court press feeds by design. */
export function categoryOfIncidentFeed(f: { publisher?: string | null; name?: string | null }): Category {
  const p = `${f.publisher ?? ''} ${f.name ?? ''}`;
  if (/court|tribunal|justice of the european union|cjeu|curia/i.test(p)) return 'court';
  if (/noyb|center for digital rights|civil liberties|ngo/i.test(p)) return 'civil_society';
  if (/department of justice|ministry|government/i.test(p)) return 'government';
  return 'regulator';
}

/** Register sources that were listed but not ingested: the stated reason (kept verbatim as access_note) → access class.
 *  Rules are tried in order; the first that matches wins. A person can correct the class in the registry. */
export function accessOfNotIngested(reason: string | null | undefined): Access {
  const r = reason ?? '';
  if (/\b(paid|paywall|subscription|purchase|fee[- ]based|licence fee)\b/i.test(r)) return 'not_collected_paid';
  if (/\blogin\b|intranet|password/i.test(r)) return 'not_collected_login';
  if (/out of scope|not a register|pointer only|overlap|double counting|superseded|already ingested|^historical|narrative|report-only|not an official source|nothing to (ingest|add)|vendor demo|not a data source|no system-level/i.test(r)) return 'not_collected_scope';
  if (/access denied|not circumvented|robots\.txt/i.test(r)) return 'not_collected_robots';
  if (/no (stated |open )?licen[cs]e|terms (could not|not) (be )?read|terms not readable|without (a |an open )?licen/i.test(r) && !/unavailable|could not be opened|unreachable/i.test(r)) return 'not_collected_terms';
  if (/unavailable|unreachable|could not be (opened|retrieved)|\b40[34]\b|\b502\b|not found|no public|no official export|no .*resource|not located|no central inventory|not retrieved|could not be read|finnes ikke/i.test(r)) return 'not_collected_technical';
  return 'not_collected_scope';
}

/** Value equality for change detection: JSON with object keys sorted (jsonb does not keep key order). */
export function sameValue(a: unknown, b: unknown): boolean {
  const norm = (v: unknown): unknown => (v instanceof Date ? v.toISOString() : Array.isArray(v) ? v.map(norm)
    : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, norm((v as Record<string, unknown>)[k])])) : v ?? null);
  return JSON.stringify(norm(a)) === JSON.stringify(norm(b));
}

/** The fixed public label of an access value (used by /v1/sources). */
export const accessLabel = (a: string) => (ACCESS as Record<string, string>)[a] ?? a;
