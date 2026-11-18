// GET /v1/search — one search across everything the platform has published. Read-only, public and cacheable.
//   /?q=&type=&country=&limit=   results grouped by type: Intelligence Hub records, institutions, countries,
//                                AIPolicy News articles, AIPolicy Weekly editions, public research outputs, published
//                                cases of the AI Incident Map and visible entries of the Algorithm Register
//   /suggest?q=                  up to 8 title suggestions (countries, institutions, record titles)
//
// Each group uses the same public filter as its own route (intel.ts, news.ts, newsletter.ts), so nothing in draft,
// review or an internal classification is reachable here. Research outputs are returned only when staff classified
// them PUBLIC, they are published or completed, and the text shown carries no personal or internal detail.
// The AI Incident Map group holds published cases only; the Algorithm Register group leaves out hidden and withdrawn
// entries (the same rules as /v1/incidents and /v1/algorithms).
//
// Matching (QA F16): words and word beginnings, never the inside of a word ("Uber" finds "Uber Eats", not
// "Gubernamental"). Full-text matches are prefix matches of every word; name and title matches use a word-start
// regular expression. Both databases compare folded text (aip_fold, migration 037), so "sao paulo" finds "São Paulo".
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps, Env } from '../app.js';
import { hit } from '../ratelimit.js';
import { scan } from '../weekly/confidential.js';
import { PUBLISHED as CASE_PUB } from '../incidents/store.js';
import { LEGAL_STATUSES, STATUS_GROUPS, countryName as caseCountry, labelOf as caseLabel } from '../incidents/constants.js';
import { countryName as registerCountry, kindLabel } from '../algorithms/constants.js';

const SEARCH_TYPES = ['record', 'institution', 'country', 'news', 'newsletter', 'research', 'incident', 'algorithm'] as const;
type SearchType = (typeof SEARCH_TYPES)[number];
type SourceKind = 'original_record' | 'ai_assisted_article' | 'newsletter' | 'research' | 'incident_case' | 'register_entry';
interface SearchResult {
  type: SearchType; id: string; title: string; snippet: string; url_path: string; country: string | null; country_name: string | null;
  date: string | null; source_kind: SourceKind;
  /** News only: the article's slug (the app opens articles by slug). Research only: the output's own public address. */
  slug?: string; external_url?: string;
  /** Incident Map and Algorithm Register: the label shown on the card (legal status, kind of record), the Incident Map
   *  status group (for its marker) and the register entry's public body. */
  tag?: string | null; status_group?: string | null; group_label?: string | null; public_body?: string | null;
}

// The public filters of the other routes (intel.ts PUB, news.ts PUBLISHED, newsletter.ts "distributed").
const RECORD_PUB = `r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL`;
const INSTITUTION_PUB = `i.state = 'published' AND i.deleted_at IS NULL`;
const NEWS_PUB = `s.status = 'published' AND s.slug IS NOT NULL`;
const NEWS_TSV = `to_tsvector('simple', coalesce(s.headline,'') || ' ' || coalesce(s.dek,'') || ' ' || coalesce(s.body,'') || ' ' || array_to_string(s.tags, ' '))`;
const EDITION_PUB = `e.status = 'distributed' AND e.number IS NOT NULL`;
// Same rule as the public research library: classified public AND published to the library by an admin.
const RESEARCH_PUB = `o.status IN ('published','completed') AND o.classification = 'public' AND o.published_at IS NOT NULL AND o.slug IS NOT NULL`;
const RESEARCH_TSV = `to_tsvector('simple', coalesce(o.title,'') || ' ' || coalesce(o.summary,'') || ' ' || coalesce(o.topic,'') || ' ' || coalesce(o.authors,'') || ' ' || coalesce(o.institution,''))`;
const HUB = '/intelligence-hub';
const REGISTER_PUB = `s.hidden_at IS NULL AND s.withdrawn_at IS NULL`;

const querySchema = z.object({
  q: z.string().trim().min(2).max(120),
  type: z.enum(SEARCH_TYPES).optional(),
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
/** Prefix query for to_tsquery: every word must match ("data protec" finds "data protection"). Null when q has no words. */
const tsQuery = (q: string) => q.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter((w) => w.length > 1).slice(0, 10).map((w) => `${w}:*`).join(' & ') || null;
const likeOf = (q: string) => `%${q.replace(/[%_\\]/g, (m) => '\\' + m)}%`;
/** A regular expression that matches q at the start of a word (PostgreSQL \m), for name and title matches. */
const wordStartOf = (q: string) => `\\m${q.trim().replace(/\s+/g, ' ').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`;
const day = (v: unknown) => (v == null ? null : (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10));

export function searchRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();

  app.get('/', async (c) => {
    const p = querySchema.safeParse(c.req.query());
    if (!p.success) return c.json({ error: 'invalid' }, 400);
    if (!(await hit(db, deps.cfg.hashSecret, 'search', c.get('clientKey'), 120, 10))) return c.json({ error: 'rate_limited' }, 429);
    const { q, type, country, limit } = p.data;
    // $1 = full-text query (null when q has no words), $2 = ILIKE pattern (escaped q, for ids and prefixes), $3 = country
    // code or null, $4 = word-start regular expression for titles and names (matched on folded text).
    const params = [tsQuery(q), likeOf(q), country ?? null, wordStartOf(q)];
    // Every query names all four parameters ("$2::text IS NULL AND false" where it needs no pattern), so PostgreSQL can type them.
    const word = (col: string) => `aip_fold(${col}) ~ aip_fold($4::text)`;
    const fts = (tsv: string) => `${tsv} @@ to_tsquery('simple', $1::text)`;
    // Full-text rank, with matches in the title first.
    const rank = (tsv: string, title: string) => `coalesce(ts_rank(${tsv}, to_tsquery('simple', $1::text)), 0) + CASE WHEN ${word(title)} THEN 1 ELSE 0 END`;
    const run = async (t: SearchType, sql: string, shape: (r: any) => Omit<SearchResult, 'type'>) => {
      // Counts are always complete; rows are fetched only for the requested type (or all types).
      const rows = (await db.query<any>(`${sql} LIMIT ${type && type !== t ? 1 : limit}`, params)).rows;
      return { type: t, count: rows[0]?.total ?? 0, items: type && type !== t ? [] : rows.map((r) => ({ type: t, ...shape(r) })) };
    };
    const recordDate = `coalesce(r.in_force_on, r.adopted_on, r.published_on, r.introduced_on, r.announced_on)`;

    const groups = [
      await run('record', `SELECT r.id, r.title, r.summary, r.country, c.name AS country_name, ${recordDate} AS date, count(*) OVER()::int AS total
        FROM intel_records r LEFT JOIN countries c ON c.code = r.country
        WHERE ${RECORD_PUB} AND ($3::text IS NULL OR r.country = $3) AND (${fts('r.search')} OR ${word('r.title')} OR ${word('r.original_title')} OR ($2::text IS NULL AND false))
        ORDER BY ${rank('r.search', 'r.title')} DESC, ${recordDate} DESC NULLS LAST, r.id`,
        (r) => ({ id: r.id, title: r.title, snippet: snippet(r.summary), url_path: `${HUB}/record/?id=${r.id}`, country: r.country, country_name: r.country_name, date: r.date, source_kind: 'original_record' })),

      await run('institution', `SELECT i.id, i.name, i.mandate, i.country, c.name AS country_name, count(*) OVER()::int AS total
        FROM intel_institutions i LEFT JOIN countries c ON c.code = i.country
        WHERE ${INSTITUTION_PUB} AND ($3::text IS NULL OR i.country = $3) AND (${fts('i.search')} OR ${word('i.name')} OR ${word('i.original_name')} OR ($2::text IS NULL AND false))
        ORDER BY ${rank('i.search', 'i.name')} DESC, i.name, i.id`,
        (r) => ({ id: r.id, title: r.name, snippet: snippet(r.mandate), url_path: `${HUB}/institution/?id=${r.id}`, country: r.country, country_name: r.country_name, date: null, source_kind: 'original_record' })),

      // $1 is not needed for countries; it is named so every query takes the same three parameters.
      await run('country', `SELECT c.code, c.name, c.slug, c.region, c.subregion, count(*) OVER()::int AS total
        FROM countries c WHERE c.slug IS NOT NULL AND ($3::text IS NULL OR c.code = $3) AND (${word('c.name')} OR c.code = upper(trim(both '%' from $2)) OR ($1::text IS NULL AND false))
        ORDER BY CASE WHEN c.name ILIKE substr($2, 2) THEN 0 ELSE 1 END, c.name`,
        (r) => ({ id: r.code, title: r.name, snippet: r.subregion === r.region ? r.region : `${r.subregion}, ${r.region}`, url_path: `${HUB}/countries/${r.slug}/`, country: r.code, country_name: r.name, date: null, source_kind: 'original_record' })),

      await run('news', `SELECT s.id, s.slug, s.headline, s.dek, s.body, s.jurisdictions, s.published_at, (SELECT name FROM countries WHERE code = s.jurisdictions[1]) AS country_name, count(*) OVER()::int AS total
        FROM news_stories s WHERE ${NEWS_PUB} AND ($3::text IS NULL OR $3 = ANY(s.jurisdictions)) AND (${fts(NEWS_TSV)} OR ${word('s.headline')} OR ($2::text IS NULL AND false))
        ORDER BY ${rank(NEWS_TSV, 's.headline')} DESC, s.published_at DESC NULLS LAST, s.id`,
        (r) => ({ id: r.id, title: r.headline ?? '', snippet: snippet(r.dek || r.body), url_path: `/news/${r.slug}/`, slug: r.slug, country: r.jurisdictions?.[0] ?? null, country_name: r.country_name ?? null, date: day(r.published_at), source_kind: 'ai_assisted_article' })),

      // Editions have no country: a country filter leaves them out, as it does research outputs.
      await run('newsletter', `SELECT e.id, e.number, e.distributed_at, v.content->>'headline' AS headline, v.content->>'intro' AS intro, count(*) OVER()::int AS total
        FROM newsletter_editions e JOIN newsletter_versions v ON v.edition_id = e.id AND v.version = e.approved_version
        WHERE ${EDITION_PUB} AND $3::text IS NULL AND (${fts(`jsonb_to_tsvector('simple', v.content, '["string"]')`)} OR ${word(`(v.content->>'headline')`)} OR ($2::text IS NULL AND false))
        ORDER BY ${rank(`jsonb_to_tsvector('simple', v.content, '["string"]')`, `(v.content->>'headline')`)} DESC, e.number DESC`,
        (r) => ({ id: r.id, title: r.headline ?? `AIPolicy Weekly ${r.number}`, snippet: snippet(r.intro), url_path: `/newsletter/edition/?n=${r.number}`, country: null, country_name: null, date: day(r.distributed_at), source_kind: 'newsletter' })),
    ];

    // Research: a small table, so the personal-and-internal-detail scan (the one the newsletter uses) runs on every match before counting.
    const research = (await db.query<any>(`SELECT o.id, o.title, o.summary, o.url, o.published_on, o.slug
      FROM research_outputs o WHERE ${RESEARCH_PUB} AND $3::text IS NULL AND (${fts(RESEARCH_TSV)} OR ${word('o.title')} OR ($2::text IS NULL AND false))
      ORDER BY ${rank(RESEARCH_TSV, 'o.title')} DESC, o.published_on DESC NULLS LAST, o.id LIMIT 200`, params)).rows
      .filter((r) => !scan(`${r.title} ${r.summary ?? ''}`).length);
    const researchGroup = { type: 'research' as const, count: research.length, items: type && type !== 'research' ? [] : research.slice(0, limit).map((r) => ({
      type: 'research' as const, id: r.id, title: r.title, snippet: snippet(r.summary), url_path: `/research/output/?slug=${r.slug}`, country: null, country_name: null, date: day(r.published_on), source_kind: 'research' as const,
      ...(/^https:\/\//.test(r.url ?? '') ? { external_url: r.url } : {}) })) };
    groups.push(researchGroup);

    // The two databases (QA F4): published Incident Map cases; Algorithm Register entries that are neither hidden nor withdrawn.
    // Both use their folded word index only (search_fold, GIN-indexed): word beginnings, accent-insensitive, and fast on
    // the ~10,000 register entries. Whole-word matches ("uber" itself, not "Übersetzung") rank first.
    const caseFts = `c.search_fold @@ to_tsquery('simple', aip_fold($1::text))`;
    const exact = (tsv: string) => `coalesce(ts_rank(${tsv}, to_tsquery('simple', aip_fold(replace($1::text, ':*', '')))), 0) * 10`;
    groups.push(await run('incident', `SELECT c.id, c.title, c.summary, c.country, c.date_key, c.legal_status, c.status_group, c.deployer, count(*) OVER()::int AS total
      FROM im_cases c WHERE ${CASE_PUB} AND ($3::text IS NULL OR c.country = $3 OR $3 = ANY(c.other_countries))
        AND (${caseFts} OR c.id = upper(trim(both '%' from $2)) OR ($4::text IS NULL AND false))
      ORDER BY ${exact('c.search_fold')} + coalesce(ts_rank(c.search_fold, to_tsquery('simple', aip_fold($1::text))), 0) DESC, c.date_key DESC NULLS LAST, c.id`,
      (r) => ({ id: r.id, title: r.title, snippet: snippet(r.summary), url_path: `/registry/incident-map/case/?id=${encodeURIComponent(r.id)}`, country: r.country, country_name: caseCountry(r.country) ?? null,
        date: r.date_key ?? null, source_kind: 'incident_case', tag: caseLabel(LEGAL_STATUSES, r.legal_status), status_group: r.status_group, group_label: STATUS_GROUPS.find((g) => g.code === r.status_group)?.label ?? null })));
    const sysFts = `s.search_fold @@ to_tsquery('simple', aip_fold($1::text))`;
    groups.push(await run('algorithm', `SELECT s.id, s.name_original, s.name_en, s.public_body, s.jurisdiction, s.kind, s.description_original, count(*) OVER()::int AS total
      FROM algo_systems s WHERE ${REGISTER_PUB} AND ($3::text IS NULL OR s.jurisdiction = $3)
        AND (${sysFts} OR s.id = upper(trim(both '%' from $2)) OR ($4::text IS NULL AND false))
      ORDER BY ${exact('s.search_fold')} + coalesce(ts_rank(s.search_fold, to_tsquery('simple', aip_fold($1::text))), 0) DESC, s.id`,
      (r) => ({ id: r.id, title: r.name_original ?? r.name_en ?? r.id, snippet: snippet(r.description_original), url_path: `${HUB}/algorithm-register/system/?id=${encodeURIComponent(r.id)}`, country: r.jurisdiction,
        country_name: /^[A-Z]{2}$/.test(r.jurisdiction ?? '') ? registerCountry(r.jurisdiction) ?? null : null, date: null, source_kind: 'register_entry', tag: kindLabel(r.kind), public_body: r.public_body })));

    const counts = Object.fromEntries(groups.map((g) => [g.type, g.count]));
    c.header('Cache-Control', 'public, max-age=60');
    return c.json({ q, type: type ?? null, country: country ?? null, total: groups.reduce((n, g) => n + g.count, 0), counts, groups: groups.filter((g) => !type || g.type === type) });
  });

  app.get('/suggest', async (c) => {
    const q = (c.req.query('q') ?? '').trim();
    if (q.length < 2 || q.length > 120) return c.json({ error: 'invalid' }, 400);
    if (!(await hit(db, deps.cfg.hashSecret, 'search-suggest', c.get('clientKey'), 300, 10))) return c.json({ error: 'rate_limited' }, 429);
    // Names that start with the query first, then names with a word that starts with it (never the inside of a word).
    const params = [wordStartOf(q), likeOf(q).slice(1)];
    const w = (col: string) => `aip_fold(${col}) ~ aip_fold($1::text)`;
    const countries = (await db.query<any>(`SELECT name, slug FROM countries WHERE slug IS NOT NULL AND ${w('name')} ORDER BY CASE WHEN name ILIKE $2 THEN 0 ELSE 1 END, name LIMIT 3`, params)).rows;
    const institutions = (await db.query<any>(`SELECT i.id, i.name FROM intel_institutions i WHERE ${INSTITUTION_PUB} AND ${w('i.name')} ORDER BY CASE WHEN i.name ILIKE $2 THEN 0 ELSE 1 END, i.name LIMIT 3`, params)).rows;
    const records = (await db.query<any>(`SELECT r.id, r.title FROM intel_records r WHERE ${RECORD_PUB} AND ${w('r.title')} ORDER BY CASE WHEN r.title ILIKE $2 THEN 0 ELSE 1 END, r.updated_at DESC LIMIT 8`, params)).rows;
    const items = [
      ...countries.map((r) => ({ type: 'country', title: r.name, url_path: `${HUB}/countries/${r.slug}/` })),
      ...institutions.map((r) => ({ type: 'institution', title: r.name, url_path: `${HUB}/institution/?id=${r.id}` })),
      ...records.map((r) => ({ type: 'record', title: r.title, url_path: `${HUB}/record/?id=${r.id}` })),
    ].slice(0, 8);
    c.header('Cache-Control', 'public, max-age=300');
    return c.json({ q, items });
  });

  return app;
}
