// GET /v1/search — one search across everything the platform has published. Read-only, public and cacheable.
//   /?q=&type=&dataset=&country=&limit=   results grouped by type: Law & Standards records, institutions, countries,
//                                AIPolicy News articles, newsletter editions (aipolicy Monthly and the Weekly archive), public research outputs, published
//                                cases of the AI Incident Map and visible entries of the Algorithm Register; counts per
//                                type, and (additions, M2.12) facets by dataset and by country
//   /suggest?q=                  up to 8 title suggestions (countries, institutions, record titles)
//
// Since M2.12 every group reads ONE index, search_documents (migration 061, modules/search/sync.ts), which holds only
// what each dataset's own public route serves: published, not deleted or merged Law & Standards records and
// institutions; published news; distributed newsletter editions; research outputs classified public and published to the
// library; published Incident Map cases; Register entries neither hidden nor withdrawn. Bias Registry reports, internal
// notes, unpublished cases and hidden entries are never in it. Research outputs are additionally scanned for personal or
// internal detail before they are counted (the scan the newsletter uses).
//
// Matching: whole words and word beginnings, never the inside of a word ("Uber" finds "Uber Eats", not "Gubernamental"),
// over folded text (aip_fold + unaccent), so "sao paulo" finds "São Paulo". The record's own entity names (aliases,
// translations, abbreviations; M1.7) and the names of the bodies it mentions are indexed with it, so an alias finds the
// record. Ranking: exact name > every word whole > word beginnings; ties by full-text rank (titles first), then date.
// Only when nothing matches at all, a misspelt name is matched by trigram similarity on names (pg_trgm, where the
// database has it), marked "fuzzy". The response shape of earlier versions is kept; fields were only added.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps, Env } from '../app.js';
import { hit } from '../ratelimit.js';
import { scan } from '../weekly/confidential.js';
import { LEGAL_STATUSES, STATUS_GROUPS, countryName as caseCountry, labelOf as caseLabel } from '../incidents/constants.js';
import { countryName as registerCountry, kindLabel } from '../algorithms/constants.js';
import { extensions } from '../core/extensions.js';
import { SEARCH_TYPES, SEARCH_DATASETS, TYPE_DATASET, type SearchType } from '../modules/search/sync.js';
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

export const querySchema = z.object({
  q: z.string().trim().min(2).max(120),
  type: z.enum(SEARCH_TYPES).optional(),
  dataset: z.enum(SEARCH_DATASETS as [string, ...string[]]).optional(),
  country: z.string().trim().toUpperCase().regex(/^([A-Z]{2}|EU|INT)$/).optional(),
  limit: z.coerce.number().int().min(1).max(20).default(6),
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
// $1 = folded prefix tsquery text, $2 = folded whole-word tsquery text, $3 = country or null, $4 = the query as typed
// (trimmed, single spaces), $5 = the folded query (exact-name comparison). Constants, so the GIN indexes are used.
const QF = `$5::text`;
const PREFIX = `to_tsquery('simple', $1::text)`;
const WHOLE = `to_tsquery('simple', $2::text)`;
const IDS = `d.ids @> ARRAY[upper($4::text)]`;
const HIT = `(d.tsv @@ ${PREFIX} OR ${IDS})`;
const TIER = `CASE WHEN ${QF} = ANY(d.names_list) OR ${IDS} THEN 0 WHEN d.tsv @@ ${WHOLE} THEN 1 ELSE 2 END`;
// Names every parameter, so PostgreSQL can type them whichever conditions a query uses.
const TYPED = `($1::text IS NULL OR $2::text IS NULL OR $3::text IS NULL OR $4::text IS NULL OR $5::text IS NULL OR true)`;
const COUNTRY = `($3::text IS NULL OR d.countries @> ARRAY[$3::text])`;
const SELECT = `d.doc_type, d.doc_id, d.title, d.summary, d.country, d.countries, d.date, d.url_path, d.attrs, c.name AS country_name`;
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

export function searchRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();

  app.get('/', async (c) => {
    const p = querySchema.safeParse(c.req.query());
    if (!p.success) return c.json({ error: 'invalid' }, 400);
    if (!(await hit(db, deps.cfg.hashSecret, 'search', c.get('clientKey'), 120, 10))) return c.json({ error: 'rate_limited' }, 429);
    const { q, type, dataset, country, limit } = p.data;
    const typed = q.replace(/\s+/g, ' ').trim();
    const expanded: string[] = [];
    const params = await foldedParams(db, q, typed, country ?? null, expanded);
    const wanted = (t: SearchType) => (!type || type === t) && (!dataset || TYPE_DATASET[t] === dataset);

    const runGroup = async (t: SearchType, fuzzy: boolean) => {
      const n = t === 'research' ? 200 : wanted(t) ? limit : 1;
      const where = fuzzy ? FUZZY : HIT;
      const order = fuzzy ? `strict_word_similarity(${QF}, d.names_fold) DESC, d.doc_id` : `tier, ts_rank(d.tsv, ${PREFIX}) DESC, ${TIE[t] ?? ''} d.doc_id`;
      const rows = (await db.query<any>(`SELECT ${SELECT}, ${fuzzy ? '3' : TIER} AS tier, count(*) OVER()::int AS total
        FROM search_documents d LEFT JOIN countries c ON c.code = d.country
        WHERE d.doc_type = '${t}' AND ${COUNTRY} AND ${where} AND ${TYPED}
        ORDER BY ${order} LIMIT ${n}`, params)).rows;
      let total = rows[0]?.total ?? 0, list = rows;
      let hidden: string[] = [];
      if (t === 'research') { hidden = rows.filter(researchHidden).map((r) => r.doc_id); list = rows.filter((r) => !researchHidden(r)); total = list.length; }
      return { group: { type: t, count: total, items: wanted(t) ? list.slice(0, limit).map((r) => ({ type: t, ...shapeOf[t](r), match: MATCH[r.tier] ?? 'prefix' })) : [] }, hidden };
    };
    const runAll = async (fuzzy: boolean) => {
      const out = [] as Awaited<ReturnType<typeof runGroup>>[];
      for (const t of SEARCH_TYPES) out.push(await runGroup(t, fuzzy));
      return out;
    };
    let results = await runAll(false);
    let fuzzy = false;
    // Nothing at all: try near spellings of names (never the inside of a word; pg_trgm only).
    // (Not for a query widened by synonyms: its terms are explicit.)
    if (params[0] && !expanded.length && typed.length >= 4 && results.every((r) => !r.group.count) && (await extensions(db)).pg_trgm) {
      const f = await runAll(true);
      if (f.some((r) => r.group.count)) { results = f; fuzzy = true; }
    }
    const groups = results.map((r) => r.group);
    const counts = Object.fromEntries(SEARCH_TYPES.map((t) => [t, groups.find((g) => g.type === t)?.count ?? 0]));
    // Facets (M2.12, additions): per dataset (from the complete counts) and per country (every matching document,
    // without the country filter, so the reader sees where else the term occurs).
    const byDataset: Record<string, number> = {};
    for (const t of SEARCH_TYPES) byDataset[TYPE_DATASET[t]] = (byDataset[TYPE_DATASET[t]] ?? 0) + counts[t]!;
    const hiddenResearch = results.flatMap((r) => r.hidden);
    const countryFacet = !groups.some((g) => g.count) && !country ? [] : (await db.query<any>(`SELECT x.code, c.name, count(*)::int AS n FROM search_documents d
        CROSS JOIN LATERAL unnest(d.countries) AS x(code) LEFT JOIN countries c ON c.code = x.code
        WHERE ${fuzzy ? FUZZY : HIT} AND ${TYPED} AND d.doc_type IN (${SEARCH_TYPES.map((t) => `'${t}'`).join(',')}) AND NOT (d.doc_type = 'research' AND d.doc_id = ANY($6::text[]))
          ${type ? `AND d.doc_type = '${type}'` : ''} ${dataset ? `AND d.dataset = '${dataset}'` : ''}
        GROUP BY 1, 2 ORDER BY 3 DESC, 1 LIMIT 30`, [...params, hiddenResearch])).rows;
    // M5.7 cross-dataset facets (additions): by year (the document's own date) and by document type, over every
    // matching published document of every dataset (the type, dataset and country filters apply as for the countries).
    const facetWhere = `${fuzzy ? FUZZY : HIT} AND ${TYPED} AND ${COUNTRY} AND d.doc_type IN (${SEARCH_TYPES.map((t) => `'${t}'`).join(',')}) AND NOT (d.doc_type = 'research' AND d.doc_id = ANY($6::text[]))
          ${type ? `AND d.doc_type = '${type}'` : ''} ${dataset ? `AND d.dataset = '${dataset}'` : ''}`;
    const anyHit = groups.some((g) => g.count);
    const yearFacet = !anyHit ? [] : (await db.query<any>(`SELECT substring(d.date from 1 for 4) AS y, count(*)::int AS n FROM search_documents d
        WHERE ${facetWhere} AND d.date ~ '^[0-9]{4}' GROUP BY 1 ORDER BY 1 DESC LIMIT 40`, [...params, hiddenResearch])).rows;
    const typeFacet = !anyHit ? [] : (await db.query<any>(`SELECT d.doc_type AS t, d.dataset AS ds, count(*)::int AS n FROM search_documents d
        WHERE ${facetWhere} GROUP BY 1, 2 ORDER BY 3 DESC, 1`, [...params, hiddenResearch])).rows;
    c.header('Cache-Control', 'public, max-age=60');
    return c.json({
      q, type: type ?? null, dataset: dataset ?? null, country: country ?? null, total: groups.reduce((n, g) => n + g.count, 0), counts,
      groups: groups.filter((g) => wanted(g.type)), fuzzy,
      facets: {
        dataset: Object.entries(byDataset).map(([id, n]) => ({ id, count: n })),
        country: countryFacet.map((r) => ({ code: r.code, name: r.name ?? r.code, count: r.n })),
        year: yearFacet.map((r) => ({ year: Number(r.y), count: r.n })),
        type: typeFacet.map((r) => ({ type: r.t, dataset: r.ds, count: r.n })),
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
