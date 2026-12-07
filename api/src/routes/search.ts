// GET /v1/search — one search across everything the platform has published. Read-only, public and cacheable. No AI:
// keyword and full-text matching over one index (search_documents); never an embedding, never a model call.
//
//   /?q=&layout=groups (default)   results grouped by type, as the website's search page shows them: Law & Standards
//                                  records, institutions, countries, AIPolicy News articles, newsletter editions, research
//                                  outputs, AI Incident Map cases, Algorithm Register entries; `groups=` asks for other
//                                  registered types too (the five databases on the shared scaffold, Governance
//                                  Implementation indicators, knowledge-graph entities, later sources)
//   /?q=&layout=list               one ranked list across every registered type, paginated (page, page_size)
//   filters (both layouts)         type/types, dataset, arm, country, region, evidence_class, from, to
//   every result                   highlight (title and a passage, <mark> around matching words), dataset, arm, evidence
//                                  class; related records from the knowledge graph (list layout by default; related=1)
//   facets                         arm, dataset, type, country, region, evidence_class, year, with counts
//   /sources                       the registered sources (search_sources, migration 281)
//   /suggest?q=                    up to 8 title suggestions (countries, institutions, record titles)
//
// The index (migrations 061, 281–283; modules/search/sync.ts) holds only what each source's own public route serves:
// published, not deleted or merged Law & Standards records and institutions; published records of the databases on the
// shared scaffold; published news; distributed newsletter editions; research outputs classified public and published to
// the library; published Incident Map cases; Register entries neither hidden nor withdrawn; public graph entities. Bias
// Registry reports, internal notes, unpublished cases and hidden entries are never in it. Research outputs are
// additionally scanned for personal or internal detail before they are counted (the scan the newsletter uses).
//
// Matching: whole words and word beginnings, never the inside of a word ("Uber" finds "Uber Eats", not "Gubernamental"),
// over folded text (aip_fold + unaccent), so "sao paulo" finds "São Paulo". The record's own entity names (aliases,
// translations, abbreviations; M1.7) and the names of the bodies it mentions are indexed with it, so an alias finds the
// record. Ranking: exact name > every word whole > word beginnings; ties by full-text rank (titles first), then date.
// Only when nothing matches at all, a misspelt name is matched by trigram similarity on names (pg_trgm, where the
// database has it), marked "fuzzy". The grouped response keeps the shape of earlier versions; fields were only added.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps, Env } from '../app.js';
import { hit } from '../ratelimit.js';
import { scan } from '../weekly/confidential.js';
import { LEGAL_STATUSES, STATUS_GROUPS, countryName as caseCountry, labelOf as caseLabel } from '../incidents/constants.js';
import { countryName as registerCountry, kindLabel } from '../algorithms/constants.js';
import { extensions } from '../core/extensions.js';
import { SEARCH_TYPES, searchLabelOf, searchSources, type SearchType } from '../modules/search/sync.js';
import { highlightOf, queryWords } from '../modules/search/highlight.js';
import { relatedOf } from '../modules/search/related.js';
import { approvedSynonyms, expandQuery } from '../modules/search/synonyms.js';

type SourceKind = 'original_record' | 'ai_assisted_article' | 'newsletter' | 'research' | 'incident_case' | 'register_entry';
type Match = 'exact' | 'word' | 'prefix' | 'fuzzy';
interface SearchResult {
  type: SearchType; id: string; title: string; snippet: string; url_path: string; country: string | null; country_name: string | null;
  date: string | null; source_kind: SourceKind;
  /** News only: the article's slug (the app opens articles by slug). Research only: the output's own public address. */
  slug?: string; external_url?: string;
  /** Incident Map and Algorithm Register: the label shown on the card (legal status, kind of record), the Incident Map
   *  status group (for its marker) and the register entry's public body. */
  tag?: string | null; status_group?: string | null; group_label?: string | null; public_body?: string | null;
  /** M2.12: how the result matched (exact name, every word whole, word beginnings, or a near spelling). */
  match?: Match;
}

const listOf = (re: RegExp, max: number, upper = false) => z.string().trim().max(600)
  .transform((v) => [...new Set(v.split(',').map((x) => (upper ? x.trim().toUpperCase() : x.trim())).filter(Boolean))])
  .pipe(z.array(z.string().regex(re)).min(1).max(max)).optional();
const DAY = /^\d{4}(-\d{2}(-\d{2})?)?$/;
export const ARMS = ['databases', 'observatories', 'analysis', 'research', 'news-publications'] as const;
export const querySchema = z.object({
  q: z.string().trim().min(2).max(120).describe('Search terms (at least 2 characters; accents and capitals are ignored; word beginnings match).'),
  type: z.string().trim().regex(/^[a-z][a-z_-]{1,40}$/).optional().describe('One document type (GET /v1/search/sources); grouped layout: only that group, with `limit` and `page`.'),
  types: listOf(/^[a-z][a-z_-]{1,40}$/, 40).describe('Document types, separated by commas (filter).'),
  groups: listOf(/^[a-z][a-z_-]{1,40}$/, 40).describe('Grouped layout: the result groups to return (default: record, institution, country, news, newsletter, research, incident, algorithm).'),
  dataset: listOf(/^[a-z][a-z0-9-]{1,40}$/, 20).describe('Dataset id(s), separated by commas.'),
  arm: listOf(new RegExp(`^(${ARMS.join('|')})$`), 5).describe('Public arm(s): databases, observatories, analysis, research, news-publications.'),
  country: listOf(/^([A-Z]{2}|EU|INT)$/, 30, true).describe('ISO 3166-1 alpha-2 code(s), EU or INT; a document matches when it concerns any of them.'),
  region: listOf(/^[\p{L}][\p{L} .,'&()-]{1,59}$/u, 10).describe('Region name(s) (as in GET /v1/countries), separated by commas.'),
  evidence_class: listOf(/^[a-z_]{3,40}$/, 8).describe('Evidence class code(s) of the common record layer (GET /v1/records/meta), or not_classified.'),
  from: z.string().trim().regex(DAY).optional().describe('Dated on or after (YYYY, YYYY-MM or YYYY-MM-DD; a document dated by year or month matches when its period overlaps).'),
  to: z.string().trim().regex(DAY).optional().describe('Dated on or before (YYYY, YYYY-MM or YYYY-MM-DD).'),
  layout: z.enum(['groups', 'list']).default('groups').describe('groups: results grouped by type (default, as before); list: one ranked list across every type, paginated.'),
  limit: z.coerce.number().int().min(1).max(20).default(6).describe('Grouped layout: results per group.'),
  page: z.coerce.number().int().min(1).max(500).default(1).describe('Page (list layout; grouped layout with `type`).'),
  page_size: z.coerce.number().int().min(1).max(50).default(20).describe('List layout: results per page.'),
  related: z.enum(['0', '1']).optional().describe('Related records from the knowledge graph on each result (default: on in the list layout, off in the grouped layout).'),
});

/** Plain text, at most `max` characters, cut at a word boundary. */
export function snippet(text: unknown, max = 220): string {
  const s = String(text ?? '').replace(/[#*_`>]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const at = cut.lastIndexOf(' ');
  return (at > max / 2 ? cut.slice(0, at) : cut).replace(/[\s,;:–-]+$/, '') + '…';
}
const words = (q: string) => q.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter((w) => w.length > 1).slice(0, 10);
/** Prefix query for to_tsquery: every word must match ("data protec" finds "data protection"). Null when q has no words. */
export const tsPrefix = (q: string) => words(q).map((w) => `${w}:*`).join(' & ') || null;
/** Whole-word query: every word must be a word of the document. */
export const tsWhole = (q: string) => words(q).join(' & ') || null;
/** Fold the query once, with the index's own folding (unaccent where available), so the group queries get constants. */
async function foldedParams(db: Deps['db'], q: string, typed: string, country: string | null, expanded?: string[]): Promise<(string | null)[]> {
  const f = (await db.query<{ p: string | null; w: string | null; qf: string; ws: string[] }>(`SELECT aip_search_fold($1::text) AS p, aip_search_fold($2::text) AS w,
    btrim(regexp_replace(aip_search_fold($3::text), '\\s+', ' ', 'g')) AS qf, ARRAY(SELECT aip_search_fold(x) FROM unnest($4::text[]) WITH ORDINALITY AS u(x, i) ORDER BY i) AS ws`,
    [tsPrefix(q), tsWhole(q), typed, words(q)])).rows[0]!;
  // M5.7: approved synonyms widen the query (none approved: the queries are exactly the plain ones).
  const syn = expanded ? await approvedSynonyms(db) : null;
  if (syn?.size && tsPrefix(q)) {
    const x = expandQuery((f.ws ?? []).flatMap((w) => words(w)), syn);
    if (x.expanded.length) { expanded!.push(...x.expanded); return [x.prefix, x.whole, country, typed, f.qf]; }
  }
  return [tsPrefix(q) ? f.p : null, tsWhole(q) ? f.w : null, country, typed, f.qf];
}
const day = (v: unknown) => (v == null ? null : (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10));

// The query is folded once (aip_search_fold, the same function the index uses) before the group queries; then
// $1 = folded prefix tsquery text, $2 = folded whole-word tsquery text, $3 = unused (NULL; countries are a filter below), $4 = the query as typed
// (trimmed, single spaces), $5 = the folded query (exact-name comparison). Constants, so the GIN indexes are used.
const QF = `$5::text`;
const PREFIX = `to_tsquery('simple', $1::text)`;
const WHOLE = `to_tsquery('simple', $2::text)`;
const IDS = `d.ids @> ARRAY[upper($4::text)]`;
const HIT = `(d.tsv @@ ${PREFIX} OR ${IDS})`;
const TIER = `CASE WHEN ${QF} = ANY(d.names_list) OR ${IDS} THEN 0 WHEN d.tsv @@ ${WHOLE} THEN 1 ELSE 2 END`;
// Names every parameter, so PostgreSQL can type them whichever conditions a query uses.
const TYPED = `($1::text IS NULL OR $2::text IS NULL OR $3::text IS NULL OR $4::text IS NULL OR $5::text IS NULL OR true)`;
// Near spellings (fallback only): the names must be similar as a whole (trigram index), and every word typed must be a
// word beginning of a name or a near spelling of a name word of about the same length (so "internal" does not find
// "international", while "transparancy" finds "transparency").
const FUZZY = `(${QF} <<% d.names_fold AND NOT EXISTS (SELECT 1 FROM unnest(regexp_split_to_array($2::text, ' & ')) qw
  WHERE NOT EXISTS (SELECT 1 FROM unnest(tsvector_to_array(d.name_tsv)) w WHERE w LIKE qw || '%' OR (length(qw) >= 4 AND abs(length(w) - length(qw)) <= 2 AND similarity(w, qw) >= 0.4))))`;
const MATCH: Record<number, Match> = { 0: 'exact', 1: 'word', 2: 'prefix', 3: 'fuzzy' };

const shapeOf: Record<SearchType, (r: any) => Omit<SearchResult, 'type' | 'match'>> = {
  record: (r) => ({ id: r.doc_id, title: r.title, snippet: snippet(r.summary), url_path: r.url_path, country: r.country, country_name: r.country_name ?? null, date: r.date ?? null, source_kind: 'original_record' }),
  institution: (r) => ({ id: r.doc_id, title: r.title, snippet: snippet(r.summary), url_path: r.url_path, country: r.country, country_name: r.country_name ?? null, date: null, source_kind: 'original_record' }),
  country: (r) => ({ id: r.doc_id, title: r.title, snippet: r.summary ?? '', url_path: r.url_path, country: r.doc_id, country_name: r.title, date: null, source_kind: 'original_record' }),
  news: (r) => ({ id: r.doc_id, title: r.title ?? '', snippet: snippet(r.summary), url_path: r.url_path, slug: r.attrs?.slug, country: r.country ?? null, country_name: r.country_name ?? null, date: r.date ?? null, source_kind: 'ai_assisted_article' }),
  newsletter: (r) => ({ id: r.doc_id, title: r.title, snippet: snippet(r.summary), url_path: r.url_path, country: null, country_name: null, date: r.date ?? null, source_kind: 'newsletter' }),
  research: (r) => ({ id: r.doc_id, title: r.title, snippet: snippet(r.summary), url_path: r.url_path, country: null, country_name: null, date: day(r.date), source_kind: 'research', ...(r.attrs?.external_url ? { external_url: r.attrs.external_url } : {}) }),
  incident: (r) => ({ id: r.doc_id, title: r.title, snippet: snippet(r.summary), url_path: r.url_path, country: r.country, country_name: caseCountry(r.country) ?? null, date: r.date ?? null, source_kind: 'incident_case',
    tag: caseLabel(LEGAL_STATUSES, r.attrs?.legal_status), status_group: r.attrs?.status_group ?? null, group_label: STATUS_GROUPS.find((g) => g.code === r.attrs?.status_group)?.label ?? null }),
  algorithm: (r) => ({ id: r.doc_id, title: r.title, snippet: snippet(r.summary), url_path: r.url_path, country: r.country,
    country_name: /^[A-Z]{2}$/.test(r.country ?? '') ? registerCountry(r.country) ?? null : null, date: null, source_kind: 'register_entry', tag: kindLabel(r.attrs?.kind), public_body: r.attrs?.public_body ?? null }),
};
// Records are sorted newest first among equals; the other types by name (as before M2.12).
const TIE: Partial<Record<SearchType, string>> = { record: 'd.date DESC NULLS LAST,', news: 'd.date DESC NULLS LAST,', newsletter: 'd.date DESC NULLS LAST,', research: 'd.date DESC NULLS LAST,', incident: 'd.date DESC NULLS LAST,', institution: 'd.title,', country: 'd.title,' };
/** Research: a small group; the personal-and-internal-detail scan (the one the newsletter uses) runs on every match. */
const researchHidden = (r: any) => scan(`${r.title} ${r.summary ?? ''}`).length > 0;
const filtersOut = (f: Filters) => ({ types: f.types ?? [], datasets: f.datasets ?? [], arms: f.arms ?? [], countries: f.countries ?? [], regions: f.regions ?? [],
  evidence_classes: f.evidence ?? [], from: f.from ?? null, to: f.to ?? null });

// ------------------------------------------------------------------ filters, facets (WP2.3)
// Parameters after the five of the folded query: $6 = research outputs held back by the personal/internal-detail scan,
// then one parameter per filter given. Every filter is a condition on the index row (indexed columns).
interface Filters { types?: string[]; datasets?: string[]; arms?: string[]; countries?: string[]; regions?: string[]; evidence?: string[]; from?: string; to?: string }
type CondKey = 'type' | 'dataset' | 'arm' | 'country' | 'region' | 'evidence' | 'date';
function conditions(f: Filters, start: number) {
  const params: unknown[] = [];
  const refs: string[] = [];
  const ref = (v: unknown, cast: string) => { params.push(v); refs.push(`$${start + params.length - 1}::${cast}`); return refs[refs.length - 1]!; };
  const cond: Record<CondKey, string> = {
    type: f.types?.length ? `d.doc_type = ANY(${ref(f.types, 'text[]')})` : 'true',
    dataset: f.datasets?.length ? `d.dataset = ANY(${ref(f.datasets, 'text[]')})` : 'true',
    arm: f.arms?.length ? `d.arm = ANY(${ref(f.arms, 'text[]')})` : 'true',
    country: f.countries?.length ? `d.countries && ${ref(f.countries, 'text[]')}` : 'true',
    region: f.regions?.length ? `d.regions && ${ref(f.regions, 'text[]')}` : 'true',
    evidence: f.evidence?.length ? `d.evidence_class = ANY(${ref(f.evidence, 'text[]')})` : 'true',
    date: f.from || f.to ? [f.from ? `d.date_end >= aip_search_day(${ref(f.from, 'text')}, false)` : '', f.to ? `d.date_start <= aip_search_day(${ref(f.to, 'text')}, true)` : ''].filter(Boolean).join(' AND ') : 'true',
  };
  // A condition left out still names its parameter, so every query can be given the same parameter list.
  const named = refs.length ? `(${refs.map((x) => `${x} IS NULL`).join(' OR ')} OR true)` : 'true';
  const all = (skip: CondKey[] = []) => [...(Object.keys(cond) as CondKey[]).filter((k) => !skip.includes(k)).map((k) => cond[k]), ...(skip.length ? [named] : [])].join(' AND ');
  return { params, cond, all };
}
const HIDDEN = `NOT (d.doc_type = 'research' AND d.doc_id = ANY($6::text[]))`;
const SELECT_ANY = `d.doc_type, d.doc_id, d.dataset, d.arm, d.title, d.summary, d.body, d.country, d.countries, d.regions, d.date, d.url_path, d.attrs, d.evidence_class, d.record_key, c.name AS country_name`;

/** Facets with counts over every matching published document of the scope. Each facet counts with every filter but its
 *  own (so a reader sees the other values to choose), except the type facet of the grouped layout (as before WP2.3). */
async function facetCounts(db: Deps['db'], params: unknown[], match: string, scope: string, c: ReturnType<typeof conditions>, typeKeepsOwn: boolean) {
  const flags = (Object.keys(c.cond) as CondKey[]).map((k) => `(${c.cond[k]}) AS f_${k}`).join(', ');
  const but = (k: CondKey | null) => (Object.keys(c.cond) as CondKey[]).filter((x) => x !== k).map((x) => `m.f_${x}`).join(' AND ');
  const rows = (await db.query<{ k: string; v: string; v2: string | null; n: number }>(`WITH m AS MATERIALIZED (
      SELECT d.doc_type, d.dataset, d.arm, d.countries, d.regions, d.evidence_class, substring(d.date from 1 for 4) AS y, ${flags}
      FROM search_documents d WHERE ${match} AND ${TYPED} AND ${scope} AND ${HIDDEN} AND ($6::text[] IS NULL OR true))
    SELECT 'arm' AS k, m.arm AS v, NULL AS v2, count(*)::int AS n FROM m WHERE ${but('arm')} AND m.arm IS NOT NULL GROUP BY 2
    UNION ALL SELECT 'dataset', m.dataset, NULL, count(*)::int FROM m WHERE ${but('dataset')} GROUP BY 2
    UNION ALL SELECT 'type', m.doc_type, min(m.dataset), count(*)::int FROM m WHERE ${typeKeepsOwn ? but(null) : but('type')} GROUP BY 2
    UNION ALL SELECT 'country', x.code, NULL, count(*)::int FROM m CROSS JOIN LATERAL unnest(m.countries) AS x(code) WHERE ${but('country')} GROUP BY 2
    UNION ALL SELECT 'region', x.r, NULL, count(*)::int FROM m CROSS JOIN LATERAL unnest(m.regions) AS x(r) WHERE ${but('region')} GROUP BY 2
    UNION ALL SELECT 'evidence_class', m.evidence_class, NULL, count(*)::int FROM m WHERE ${but('evidence')} AND m.evidence_class IS NOT NULL GROUP BY 2
    UNION ALL SELECT 'year', m.y, NULL, count(*)::int FROM m WHERE ${but('date')} AND m.y ~ '^[0-9]{4}$' GROUP BY 2`, params)).rows;
  const of = (k: string) => rows.filter((r) => r.k === k).sort((a, b) => b.n - a.n || String(a.v).localeCompare(String(b.v)));
  const codes = of('country').slice(0, 30).map((r) => r.v);
  const names = new Map(codes.length ? (await db.query<{ code: string; name: string }>(`SELECT code, name FROM countries WHERE code = ANY($1::text[])`, [codes])).rows.map((r) => [r.code, r.name]) : []);
  return {
    arm: of('arm').map((r) => ({ arm: r.v, count: r.n })),
    dataset: of('dataset').map((r) => ({ id: r.v, count: r.n })),
    type: of('type').map((r) => ({ type: r.v, dataset: r.v2, count: r.n })),
    country: of('country').slice(0, 30).map((r) => ({ code: r.v, name: names.get(r.v) ?? r.v, count: r.n })),
    region: of('region').map((r) => ({ region: r.v, count: r.n })),
    evidence_class: of('evidence_class').map((r) => ({ code: r.v, count: r.n })),
    year: rows.filter((r) => r.k === 'year').sort((a, b) => b.v.localeCompare(a.v)).slice(0, 40).map((r) => ({ year: Number(r.v), count: r.n })),
  };
}

/** A result of any type: the type's own card fields (the eight original groups), or the common fields plus the
 *  source's public card fields (`attrs`) for the other sources. */
function shapeAny(r: any, match: Match, qw: string[]) {
  const legacy = (SEARCH_TYPES as readonly string[]).includes(r.doc_type);
  const base: any = legacy ? shapeOf[r.doc_type as SearchType](r)
    : { id: r.doc_id, title: r.title, snippet: snippet(r.summary), url_path: r.url_path, country: r.country ?? null, country_name: r.country_name ?? null, date: r.date ?? null,
      source_kind: r.doc_type === 'entity' ? 'graph_entity' : 'original_record', attrs: r.attrs ?? {} };
  return { type: r.doc_type, ...base, dataset: r.dataset, database: searchLabelOf(r.dataset), arm: r.arm ?? null, countries: r.countries ?? [], regions: r.regions ?? [], evidence_class: r.evidence_class ?? null,
    match, highlight: highlightOf(base.title ?? '', [r.summary, r.body], base.snippet, qw), ...(r.record_key ? { record_key: r.record_key } : {}) };
}

export function searchRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();

  /** The registered search sources (migration 281): document type, dataset, arm. Never a Bias Registry source. */
  app.get('/sources', async (c) => {
    const rows = (await db.query<any>(`SELECT s.doc_type, s.dataset, s.arm, s.subject_type, (SELECT count(*) FROM search_documents d WHERE d.doc_type = s.doc_type)::int AS documents
      FROM search_sources s WHERE s.enabled ORDER BY s.position, s.doc_type`)).rows;
    c.header('Cache-Control', 'public, max-age=300');
    return c.json({ arms: ARMS, sources: rows.map((r) => ({ type: r.doc_type, dataset: r.dataset, database: searchLabelOf(r.dataset), arm: r.arm, record_layer: !!r.subject_type && r.subject_type !== 'ent_entities', documents: r.documents })),
      evidence_classes: (await db.query<any>(`SELECT code FROM ke_evidence_classes ORDER BY position`).catch(() => ({ rows: [] }))).rows.map((r: any) => r.code).concat('not_classified') });
  });

  app.get('/', async (c) => {
    const p = querySchema.safeParse(c.req.query());
    if (!p.success) return c.json({ error: 'invalid' }, 400);
    const { q, type, layout, limit, page, page_size } = p.data;
    const sources = await searchSources(db);
    const known = new Map(sources.map((s) => [s.doc_type, s]));
    for (const t of [type, ...(p.data.types ?? []), ...(p.data.groups ?? [])]) if (t && !known.has(t)) return c.json({ error: 'invalid', field: 'type' }, 400);
    const datasets = new Set(sources.map((s) => s.dataset));
    if (p.data.dataset?.some((d) => !datasets.has(d))) return c.json({ error: 'invalid', field: 'dataset' }, 400);
    if (!(await hit(db, deps.cfg.hashSecret, 'search', c.get('clientKey'), 120, 10))) return c.json({ error: 'rate_limited' }, 429);
    const typed = q.replace(/\s+/g, ' ').trim();
    const expanded: string[] = [];
    const base = await foldedParams(db, q, typed, null, expanded);
    const qw = queryWords(q, expanded);
    const types = [...new Set([...(type ? [type] : []), ...(p.data.types ?? [])])];
    const f: Filters = { types: types.length ? types : undefined, datasets: p.data.dataset, arms: p.data.arm, countries: p.data.country, regions: p.data.region, evidence: p.data.evidence_class, from: p.data.from, to: p.data.to };
    const fc = conditions(f, 7);
    const scopeTypes = layout === 'list' ? sources.map((s) => s.doc_type)
      : [...new Set([...(p.data.groups ?? SEARCH_TYPES), ...types])].filter((t) => known.has(t)).sort((a, b) => known.get(a)!.position - known.get(b)!.position);
    const scope = `d.doc_type IN (${scopeTypes.map((t) => `'${t}'`).join(',')})`;   // registered type names only (checked above)
    const withRelated = p.data.related ? p.data.related === '1' : layout === 'list';
    const canFuzzy = !!base[0] && !expanded.length && typed.length >= 4;

    // Research outputs: the personal-and-internal-detail scan (the one the newsletter uses) runs on every match.
    const hiddenOf = async (match: string) => !scopeTypes.includes('research') ? [] : (await db.query<any>(`SELECT d.doc_id, d.title, d.summary FROM search_documents d
        WHERE d.doc_type = 'research' AND ${match} AND ${TYPED} LIMIT 2000`, base)).rows.filter(researchHidden).map((r) => r.doc_id as string);
    const paramsOf = (hidden: string[]) => [...base, hidden, ...fc.params];

    if (layout === 'list') {
      const run = async (fuzzy: boolean) => {
        const match = fuzzy ? FUZZY : HIT;
        const hidden = await hiddenOf(match);
        const params = paramsOf(hidden);
        // Across types: exact name > every word whole > word beginnings; then the documents whose name holds every word;
        // then full-text rank (titles weigh most), date, title. Never a weighting by type or source.
        const order = fuzzy ? `strict_word_similarity(${QF}, d.names_fold) DESC` : `tier, (d.name_tsv @@ ${PREFIX}) DESC, ts_rank(d.tsv, ${PREFIX}) DESC`;
        const rows = (await db.query<any>(`SELECT ${SELECT_ANY}, ${fuzzy ? '3' : TIER} AS tier, count(*) OVER()::int AS total
          FROM search_documents d LEFT JOIN countries c ON c.code = d.country
          WHERE ${scope} AND ${match} AND ${fc.all()} AND ${HIDDEN} AND ${TYPED}
          ORDER BY ${order}, d.date_start DESC NULLS LAST, d.title, d.doc_type, d.doc_id LIMIT ${page_size} OFFSET ${(page - 1) * page_size}`, params)).rows;
        let total = rows[0]?.total ?? 0;
        if (!rows.length && page > 1) total = (await db.query<any>(`SELECT count(*)::int AS n FROM search_documents d WHERE ${scope} AND ${match} AND ${fc.all()} AND ${HIDDEN} AND ${TYPED}`, params)).rows[0].n;
        return { rows, total, params, match };
      };
      let r = await run(false), fuzzy = false;
      if (!r.total && canFuzzy && (await extensions(db)).pg_trgm) { const x = await run(true); if (x.total) { r = x; fuzzy = true; } }
      const related = withRelated ? await relatedOf(db, r.rows.map((x) => x.record_key ?? (x.doc_type === 'entity' ? `ent_entities:${x.doc_id}` : '')).filter(Boolean)) : null;
      const facets = await facetCounts(db, r.params, r.match, scope, fc, false);
      c.header('Cache-Control', 'public, max-age=60');
      return c.json({
        q, layout, filters: filtersOut(f), total: r.total, page, page_size, pages: Math.ceil(r.total / page_size), fuzzy,
        results: r.rows.map((x) => {
          const item: any = shapeAny(x, MATCH[x.tier] ?? 'prefix', qw);
          if (related) item.related = related.get(x.record_key ?? `ent_entities:${x.doc_id}`) ?? null;
          return item;
        }),
        facets, ...(expanded.length ? { synonyms_applied: expanded } : {}),
      });
    }

    // Grouped layout (the website's search page): one group per type, as before WP2.3; the filters apply to every group.
    const groupFilter = (t: string) => (!types.length || types.includes(t)) && (!f.datasets || f.datasets.includes(known.get(t)!.dataset)) && (!f.arms || f.arms.includes(known.get(t)!.arm ?? ''));
    const across = fc.all(['type', 'dataset', 'arm']);
    const runGroup = async (t: string, fuzzy: boolean, params: unknown[]) => {
      const wanted = groupFilter(t);
      const n = wanted ? limit : 1;
      const where = fuzzy ? FUZZY : HIT;
      const order = fuzzy ? `strict_word_similarity(${QF}, d.names_fold) DESC, d.doc_id` : `tier, ts_rank(d.tsv, ${PREFIX}) DESC, ${TIE[t as SearchType] ?? 'd.date DESC NULLS LAST, d.title,'} d.doc_id`;
      const offset = wanted && (type || types.length === 1) ? (page - 1) * limit : 0;
      const rows = (await db.query<any>(`SELECT ${SELECT_ANY}, ${fuzzy ? '3' : TIER} AS tier, count(*) OVER()::int AS total
        FROM search_documents d LEFT JOIN countries c ON c.code = d.country
        WHERE d.doc_type = '${t}' AND ${where} AND ${across} AND ${HIDDEN} AND ${TYPED}
        ORDER BY ${order} LIMIT ${n} OFFSET ${offset}`, params)).rows;
      const total = rows[0]?.total ?? (offset ? (await db.query<any>(`SELECT count(*)::int AS n FROM search_documents d WHERE d.doc_type = '${t}' AND ${where} AND ${across} AND ${HIDDEN} AND ${TYPED}`, params)).rows[0].n : 0);
      return { type: t, count: total, wanted, rows: wanted ? rows : [] };
    };
    const runAll = async (fuzzy: boolean) => {
      const hidden = await hiddenOf(fuzzy ? FUZZY : HIT);
      const params = paramsOf(hidden);
      const out = [] as Awaited<ReturnType<typeof runGroup>>[];
      for (const t of scopeTypes) out.push(await runGroup(t, fuzzy, params));
      return { out, params };
    };
    let res = await runAll(false);
    let fuzzy = false;
    // Nothing at all: try near spellings of names (never the inside of a word; pg_trgm only).
    // (Not for a query widened by synonyms: its terms are explicit.)
    if (canFuzzy && res.out.every((r) => !r.count) && (await extensions(db)).pg_trgm) {
      const x = await runAll(true);
      if (x.out.some((r) => r.count)) { res = x; fuzzy = true; }
    }
    const shown = res.out.filter((g) => g.wanted).flatMap((g) => g.rows);
    const related = withRelated ? await relatedOf(db, shown.map((x) => x.record_key ?? (x.doc_type === 'entity' ? `ent_entities:${x.doc_id}` : '')).filter(Boolean)) : null;
    const groups = res.out.filter((g) => g.wanted).map((g) => ({ type: g.type, count: g.count, items: g.rows.map((x) => {
      const item: any = shapeAny(x, MATCH[x.tier] ?? 'prefix', qw);
      if (related) item.related = related.get(x.record_key ?? `ent_entities:${x.doc_id}`) ?? null;
      return item;
    }) }));
    const counts = Object.fromEntries(res.out.map((g) => [g.type, g.count]));
    // Facets: per dataset from the complete counts (as before); the others over every matching document of the groups.
    const byDataset: Record<string, number> = {};
    for (const g of res.out) { const ds = known.get(g.type)!.dataset; byDataset[ds] = (byDataset[ds] ?? 0) + g.count; }
    const anyHit = res.out.some((g) => g.count);
    const fx = anyHit || f.countries || f.regions || f.evidence || f.from || f.to ? await facetCounts(db, res.params, fuzzy ? FUZZY : HIT, scope, fc, true) : null;
    c.header('Cache-Control', 'public, max-age=60');
    return c.json({
      q, type: type ?? null, dataset: p.data.dataset?.length === 1 ? p.data.dataset[0] : p.data.dataset ?? null, country: p.data.country?.length === 1 ? p.data.country[0] : p.data.country ?? null,
      layout, filters: filtersOut(f), total: res.out.reduce((n, g) => n + g.count, 0), counts, groups, fuzzy,
      facets: {
        dataset: Object.entries(byDataset).map(([id, n]) => ({ id, count: n, database: searchLabelOf(id) })),
        country: fx?.country ?? [], year: anyHit ? fx?.year ?? [] : [], type: anyHit ? fx?.type ?? [] : [],
        arm: fx?.arm ?? [], region: fx?.region ?? [], evidence_class: fx?.evidence_class ?? [],
      },
      ...(expanded.length ? { synonyms_applied: expanded } : {}),
    });
  });

  app.get('/suggest', async (c) => {
    const q = (c.req.query('q') ?? '').trim();
    if (q.length < 2 || q.length > 120) return c.json({ error: 'invalid' }, 400);
    if (!(await hit(db, deps.cfg.hashSecret, 'search-suggest', c.get('clientKey'), 300, 10))) return c.json({ error: 'rate_limited' }, 429);
    const params = await foldedParams(db, q, q.replace(/\s+/g, ' '), null);
    if (!params[0]) { c.header('Cache-Control', 'public, max-age=300'); return c.json({ q, items: [] }); }
    // Names only (titles and the record's own aliases), never body text; names that start with the query first.
    const pick = async (t: SearchType, n: number) => (await db.query<any>(`SELECT d.title, d.url_path FROM search_documents d
      WHERE d.doc_type = '${t}' AND d.name_tsv @@ ${PREFIX} AND ${TYPED}
      ORDER BY CASE WHEN aip_search_fold(d.title) LIKE replace(replace(replace(${QF}, '\\', '\\\\'), '%', '\\%'), '_', '\\_') || '%' THEN 0 ELSE 1 END,
        ${t === 'record' ? 'd.date DESC NULLS LAST,' : ''} d.title LIMIT ${n}`, params)).rows.map((r) => ({ type: t, title: r.title, url_path: r.url_path }));
    const items = [...(await pick('country', 3)), ...(await pick('institution', 3)), ...(await pick('record', 8))].slice(0, 8);
    c.header('Cache-Control', 'public, max-age=300');
    return c.json({ q, items });
  });

  return app;
}
