// "Ask aipolicy" guided research: what each database can and cannot answer, and the query across databases
// (docs/RESEARCH-ASSISTANT.md §3–§4). Deterministic SQL over PUBLISHED records only: every count and every record comes
// through the intelligence layer's adapters (modules/intelligence/datasets.ts), which carry the same public filter as each
// database's own public route; an unlisted or planned database takes no part. Text words are matched in the public search
// index (search_documents), which holds published records only.
//
// NEVER a rank, score, index or weighting: counts per database are never added together; jurisdictions are listed by
// name, years in order, records by title. Absence of records is not absence of activity, and the answer says so.
//
// SQL only; no dataset module is imported (scripts/check-boundaries.mjs, R4). Request values are always parameters.
import type { Db } from '../../db.js';
import { ADAPTERS, iso, provenanceOf, publicAdapterOf, publicDatasets, type Adapter } from '../intelligence/datasets.js';
import { SECTORS, sectorOf } from '../intelligence/sectors.js';
import { relatedRecords } from '../intelligence/related.js';
import { NOTES } from '../intelligence/notes.js';
import { datasetRows, liveFacts, licenceOf, citationOf, type DatasetRow } from '../publishing/datasets.js';
import { SOURCE_LICENCE_SQL } from '../observatory/public.js';

/** The data dictionary shape served at <dataset API>/dictionary.json (routes/dictionary.ts), passed in by the route. */
export interface DictValueLike { code: string; label: string; definition: string | null }
export interface DictFieldLike { name: string; label: string; type: string; format?: string; description: string | null; values?: DictValueLike[] }
export interface DictTableLike { name: string; label: string; fields: DictFieldLike[] }
export type DictionaryOf = (dataset: string) => Promise<DictTableLike[] | null>;

/** Which document type of the search index holds each database's records. */
export const SEARCH_DOC_TYPE: Record<string, string> = Object.fromEntries(ADAPTERS.map((a) => [a.id,
  a.id === 'incident-map' ? 'incident' : a.id === 'law-and-standards' ? 'record' : a.id === 'algorithm-register' ? 'algorithm' : a.id]));

/** Reasons a database cannot answer part of a question (codes; the page words them from its content file). */
/** 'no_records_published': the database holds no published record at all; 'no_match': it does, but none matches the
 *  query (Phase 5 fix 4: the two used to be reported alike). */
export type Limit = 'aggregate_only' | 'not_record_based' | 'no_sector_field' | 'no_code_for_sector' | 'no_records_published' | 'no_match';

export const MAX_JURISDICTIONS = 12;
export const MAX_SECTORS = 6;
export const MAX_WORDS = 6;
export const PAGE_SIZE = 20;
export const EXPORT_MAX_PER_DATASET = 5000;

export interface Query { datasets: string[]; jurisdictions: string[]; sectors: string[]; from: number | null; to: number | null; words: string[] }

const site = (base: string, path: string) => `${base.replace(/\/$/, '')}${path}`;

async function listed(db: Db) {
  const pub = await publicDatasets(db);
  const rows = new Map((await datasetRows(db, { publicOnly: true })).map((r) => [r.id, r]));
  return pub.map((d) => ({ d, row: rows.get(d.id)! })).filter((x) => x.row);
}
const facts = (db: Db, row: DatasetRow) => liveFacts(db, row, { registryPublicMin: Number.MAX_SAFE_INTEGER, registryCellMin: Number.MAX_SAFE_INTEGER });

/** Per database: what it holds, the filters it can take, its missing data, its limits and method notes. */
/**
 * Address of a dataset's data dictionary: <dataset API>/dictionary.json (routes/dictionary.ts DICTIONARY_DATASETS). The
 * Bias Registry's catalogue address is its statistics endpoint (/v1/registry/stats); its dictionary is served one
 * level up, at /v1/registry/dictionary.json.
 */
const dictionaryUrl = (apiUrl: string | null | undefined) => (apiUrl ? `${apiUrl.replace(/^\/v1\/registry\/stats$/, '/v1/registry')}/dictionary.json` : null);

export async function catalogue(db: Db, o: { dictionaries: string[]; registryCellMin: number }) {
  const at = new Date().toISOString();
  const out = [];
  for (const { d, row } of await listed(db)) {
    const a = await publicAdapterOf(db, d.id);   // the completeness rule: no hidden sector or year field
    let missing: Record<string, number> | null = null;
    if (a) {
      const allSectorCodes = [...new Set(SECTORS.flatMap((s) => s.codes[a.id] ?? []))];
      const r = (await db.query<any>(`SELECT count(*)::int AS n, count(*) FILTER (WHERE ${a.countryExpr} IS NULL)::int AS nj, count(*) FILTER (WHERE (${a.yearExpr}) IS NULL)::int AS ny
          ${a.sectorExpr ? `, count(*) FILTER (WHERE NOT ((${a.sectorExpr}) && $1::text[]))::int AS ns` : ''} FROM ${a.from} WHERE ${a.where}`, a.sectorExpr ? [allSectorCodes] : [])).rows[0];
      missing = { published: Number(r.n), without_jurisdiction: Number(r.nj), without_year: Number(r.ny), ...(a.sectorExpr ? { without_sector: Number(r.ns) } : {}) };
    }
    const limits: Limit[] = [];
    if (row.aggregate_only) limits.push('aggregate_only');
    else if (!a) limits.push('not_record_based');
    if (a && !a.sectorExpr) limits.push('no_sector_field');
    if (missing && missing.published === 0) limits.push('no_records_published');
    const f = await facts(db, row);
    out.push({
      id: d.id, number: d.number, name: d.name, short_name: d.short_name, record_unit: d.record_unit, page_url: d.page_url, methodology_url: d.methodology_url,
      api_url: row.api_url, dictionary_url: o.dictionaries.includes(d.id) ? dictionaryUrl(row.api_url) : null,
      description: row.description, coverage: row.coverage, limitations: (row.limitations ?? []).map((t) => t.replace('{k}', String(o.registryCellMin))),
      licence: licenceOf(row), citation: citationOf(row.citation, f),
      can: { list_records: !!a, jurisdiction: !!a, year: !!a, sector: !!a?.sectorExpr, words: !!a },
      missing_data: missing, limits, provenance: a ? provenanceOf(a, at) : null,
    });
  }
  return { generated_at: at, notes: { published_only: NOTES.published_only, absence: NOTES.absence, not_ranking: NOTES.not_ranking, coverage_change: NOTES.coverage_change, sectors: NOTES.sectors,
    register_basis: NOTES.register_basis, confirmed_links_only: NOTES.confirmed_links_only, bias_registry: NOTES.bias_registry, governance: NOTES.governance }, datasets: out };
}

// ------------------------------------------------------------------ the query
/** The folded prefix query for the index (every word must begin a word of the record), or null. */
export async function wordsQuery(db: Db, words: string[]): Promise<string | null> {
  const clean = words.map((w) => w.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()).filter((w) => w.length >= 2).slice(0, MAX_WORDS);
  if (!clean.length) return null;
  const folded = (await db.query<{ f: string }>(`SELECT aip_search_fold($1::text) AS f`, [clean.join(' ')])).rows[0]!.f ?? '';
  const parts = folded.replace(/[^\p{L}\p{N}\s]+/gu, ' ').split(/\s+/).filter((w) => w.length >= 2).slice(0, MAX_WORDS);
  return parts.length ? parts.map((w) => `${w}:*`).join(' & ') : null;
}

interface Built { where: string; params: unknown[]; applicable: boolean; limits: Limit[] }
function build(a: Adapter, q: Query, ts: string | null, o: { words?: boolean; jurisdiction?: string | null } = {}): Built {
  const p: unknown[] = [];
  const w = [a.where];
  const limits: Limit[] = [];
  let applicable = true;
  const js = o.jurisdiction ? [o.jurisdiction] : q.jurisdictions;
  if (js.length) { p.push(js); w.push(`${a.countryExpr} = ANY($${p.length}::text[])`); }
  // Phase 5 fix 1: a year filter never drops a record WITHOUT a year; it is kept and counted apart (`without_year`).
  if (q.from != null) { p.push(q.from); w.push(`((${a.yearExpr}) IS NULL OR (${a.yearExpr}) >= $${p.length}::int)`); }
  if (q.to != null) { p.push(q.to); w.push(`((${a.yearExpr}) IS NULL OR (${a.yearExpr}) <= $${p.length}::int)`); }
  if (q.sectors.length) {
    if (!a.sectorExpr) { applicable = false; limits.push('no_sector_field'); }
    else {
      const codes = [...new Set(q.sectors.flatMap((s) => sectorOf(s)?.codes[a.id] ?? []))];
      if (!codes.length) { applicable = false; limits.push('no_code_for_sector'); }
      else { p.push(codes); w.push(`(${a.sectorExpr}) && $${p.length}::text[]`); }
    }
  }
  if (ts && o.words !== false) { p.push(SEARCH_DOC_TYPE[a.id]); p.push(ts); w.push(`EXISTS (SELECT 1 FROM search_documents sd WHERE sd.doc_type = $${p.length - 1} AND sd.doc_id = ${a.idExpr} AND sd.tsv @@ to_tsquery('simple', $${p.length}::text))`); }
  return { where: w.join(' AND '), params: p, applicable, limits };
}

async function count(db: Db, a: Adapter, b: Built) {
  if (!b.applicable) return null;
  return Number((await db.query<any>(`SELECT count(*)::int AS n FROM ${a.from} WHERE ${b.where}`, b.params)).rows[0].n);
}

/** Source links and the licence of the source content of some records of one database. */
async function sourcesOf(db: Db, a: Adapter, ids: string[]): Promise<Map<string, { links: { url: string; title: string | null; publisher: string | null }[]; source_licence: string | null }>> {
  const out = new Map<string, { links: { url: string; title: string | null; publisher: string | null }[]; source_licence: string | null }>();
  if (!ids.length) return out;
  const put = (id: string, url: string | null, title: string | null, publisher: string | null) => {
    if (!url || !/^https?:\/\//i.test(url)) return;
    const e = out.get(id) ?? { links: [], source_licence: null };
    if (!e.links.some((l) => l.url === url) && e.links.length < 3) e.links.push({ url, title, publisher });
    out.set(id, e);
  };
  if (a.id === 'incident-map') {
    for (const r of (await db.query<any>(`SELECT case_id AS id, url, title, publisher FROM im_sources WHERE case_id = ANY($1::text[]) ORDER BY case_id, position`, [ids])).rows) put(r.id, r.url, r.title, r.publisher);
  } else if (a.id === 'law-and-standards') {
    for (const r of (await db.query<any>(`SELECT id::text AS id, official_url AS url FROM intel_records WHERE id::text = ANY($1::text[])`, [ids])).rows) put(r.id, r.url, null, null);
    for (const r of (await db.query<any>(`SELECT DISTINCT ON (record_id, url) record_id::text AS id, url, source_title AS title, publisher FROM intel_evidence WHERE record_id::text = ANY($1::text[]) AND url IS NOT NULL ORDER BY record_id, url`, [ids])).rows) put(r.id, r.url, r.title, r.publisher);
  } else if (a.id === 'algorithm-register') {
    for (const r of (await db.query<any>(`SELECT s.id, s.entry_url AS url, src.name, src.licence FROM algo_systems s LEFT JOIN algo_sources src ON src.id = s.source_id WHERE s.id = ANY($1::text[])`, [ids])).rows) {
      put(r.id, r.url, r.name ?? null, null);
      const e = out.get(r.id) ?? { links: [], source_licence: null };
      e.source_licence = r.licence ?? null;
      out.set(r.id, e);
    }
  } else if (a.recordType === 'obs_records') {
    for (const r of (await db.query<any>(`SELECT s.record_id AS id, s.url, s.title, s.publisher FROM obs_sources s WHERE s.record_id = ANY($1::text[]) ORDER BY s.record_id, s.position`, [ids])).rows) put(r.id, r.url, r.title, r.publisher);
    for (const r of (await db.query<any>(`SELECT s.record_id AS id, string_agg(DISTINCT ${SOURCE_LICENCE_SQL}, '; ') AS lic FROM obs_sources s LEFT JOIN src_sources src ON src.id = s.source_id
        WHERE s.record_id = ANY($1::text[]) GROUP BY 1`, [ids])).rows) { const e = out.get(r.id) ?? { links: [], source_licence: null }; e.source_licence = r.lic ?? null; out.set(r.id, e); }
  }
  return out;
}

export interface ResultOptions { siteUrl: string; page?: number; pageSize?: number; related?: boolean; dictionaryOf?: DictionaryOf; exportAll?: boolean }

const FILTER_FIELD = { jurisdiction: /\b(country|jurisdiction)\b/i, year: /\b(year|date|adopted|introduced)\b/i, sector: /\b(sector|sectors|policy area)\b/i };

/** Counts, comparisons (never rankings), matching published records with citations, field explanations, confirmed links. */
export async function results(db: Db, q: Query, o: ResultOptions) {
  const at = new Date().toISOString();
  const ts = await wordsQuery(db, q.words);
  const all = await listed(db);
  const chosen = all.filter((x) => q.datasets.includes(x.d.id));
  const jnames = q.jurisdictions.length ? new Map((await db.query<any>(`SELECT code, name FROM countries WHERE code = ANY($1::text[])`, [q.jurisdictions])).rows.map((r) => [r.code, r.name])) : new Map<string, string>();
  const jurisdictions = q.jurisdictions.filter((c) => jnames.has(c)).map((c) => ({ code: c, name: jnames.get(c)! })).sort((a, b) => a.name.localeCompare(b.name, 'en') || a.code.localeCompare(b.code));
  const size = Math.max(1, Math.min(50, o.pageSize ?? PAGE_SIZE));
  const page = Math.max(1, Math.floor(o.page ?? 1));
  const blocks = [];
  for (const { d, row } of chosen) {
    const a = await publicAdapterOf(db, d.id);   // the completeness rule: no hidden sector or year field
    const base = { dataset: d.id, name: d.name, short_name: d.short_name, record_unit: d.record_unit, page_url: d.page_url, methodology_url: d.methodology_url,
      licence: licenceOf(row), dictionary_url: dictionaryUrl(row.api_url) };
    if (!a) {
      blocks.push({ ...base, applicable: false, limits: [row.aggregate_only ? 'aggregate_only' : 'not_record_based'] as Limit[], published: null, records: [], by_jurisdiction: null, by_year: null, provenance: null });
      continue;
    }
    const b = build(a, q, ts);
    const n = await count(db, a, b);
    const without_words = ts && b.applicable ? await count(db, a, build(a, q, ts, { words: false })) : null;
    const withoutSectorFilter = !b.applicable && b.limits.includes('no_sector_field') ? await count(db, a, build(a, { ...q, sectors: [] }, ts)) : null;
    let by_jurisdiction = null, by_year = null, no_year = null, records: any[] = [];
    if (b.applicable && n != null) {
      // Comparison by jurisdiction: every jurisdiction asked, by name, including those with none (shown as "no records published yet").
      if (jurisdictions.length >= 2) {
        by_jurisdiction = [];
        // published_any: the jurisdiction's published records without the other filters, so the page can tell "none
        // match" from "none published" (fix 4).
        for (const j of jurisdictions) by_jurisdiction.push({ code: j.code, name: j.name, published: await count(db, a, build(a, q, ts, { jurisdiction: j.code })),
          published_any: await count(db, a, build(a, { ...q, sectors: [], from: null, to: null, words: [] }, null, { jurisdiction: j.code })) });
      }
      const ys = (await db.query<any>(`SELECT (${a.yearExpr}) AS y, count(*)::int AS n FROM ${a.from} WHERE ${b.where} GROUP BY 1 ORDER BY 1 NULLS LAST`, b.params)).rows;
      by_year = ys.filter((r) => r.y != null).map((r) => ({ year: Number(r.y), published: Number(r.n) }));
      no_year = ys.filter((r) => r.y == null).reduce((s, r) => s + Number(r.n), 0);
      const lim = o.exportAll ? EXPORT_MAX_PER_DATASET : size;
      const off = o.exportAll ? 0 : (page - 1) * size;
      const rows = n ? (await db.query<any>(`SELECT ${a.idExpr} AS id, ${a.titleExpr} AS title, ${a.countryExpr} AS country, (${a.yearExpr}) AS year, ${a.publishedExpr} AS p, ${a.updatedExpr} AS u
          FROM ${a.from} WHERE ${b.where} ORDER BY lower(${a.titleExpr}), ${a.idExpr} LIMIT ${lim} OFFSET ${off}`, b.params)).rows : [];
      const ids = rows.map((r) => String(r.id));
      const src = await sourcesOf(db, a, ids);
      const snip = ids.length ? new Map((await db.query<any>(`SELECT doc_id, left(coalesce(summary, ''), 400) AS s FROM search_documents WHERE doc_type = $1 AND doc_id = ANY($2::text[])`, [SEARCH_DOC_TYPE[a.id], ids])).rows.map((r) => [r.doc_id, r.s])) : new Map();
      const cit = citationOf(row.citation, await facts(db, row));
      const cnames = new Map((await db.query<any>(`SELECT code, name FROM countries WHERE code = ANY($1::text[])`, [[...new Set(rows.map((r) => r.country).filter(Boolean))]])).rows.map((r) => [r.code, r.name]));
      records = [];
      for (const r of rows) {
        const id = String(r.id);
        const url = site(o.siteUrl, a.page(id));
        const s = src.get(id);
        const rel = o.related === false ? [] : (await relatedRecords(db, a.recordType, id)).links.map((l) => ({ relation_label: l.relation_label, direction: l.direction, dataset: l.record.dataset, id: l.record.id, title: l.record.title, url: site(o.siteUrl, l.record.url) }));
        records.push({ id, dataset: d.id, title: r.title, country: r.country ?? null, country_name: r.country ? cnames.get(r.country) ?? r.country : null, year: r.year == null ? null : Number(r.year),
          summary: snippetOf(snip.get(id)), url, sources: s?.links ?? [], licence: licenceOf(row)?.id ?? null, source_licence: s?.source_licence ?? null,
          published_at: iso(r.p), updated_at: iso(r.u), citation: cit ? `${cit.text} Record ${id}: ${url}` : `${d.name}, record ${id}: ${url}`, related: rel });
      }
    }
    let fields: DictFieldLike[] = [];
    if (o.dictionaryOf) {
      const tables = (await o.dictionaryOf(d.id)) ?? [];
      const used = [FILTER_FIELD.jurisdiction, FILTER_FIELD.year, ...(a.sectorExpr ? [FILTER_FIELD.sector] : [])];
      fields = tables.flatMap((t) => t.fields).filter((f) => used.some((re) => re.test(f.label) || re.test(f.name))).slice(0, 8)
        .map((f) => ({ name: f.name, label: f.label, type: f.type, ...(f.format ? { format: f.format } : {}), description: f.description, ...(f.values && f.values.length <= 40 ? { values: f.values } : {}) }));
    }
    const total = n === 0 ? await count(db, a, build(a, { ...q, jurisdictions: [], sectors: [], from: null, to: null, words: [] }, null)) : null;
    blocks.push({ ...base, applicable: b.applicable, limits: [...b.limits, ...(n === 0 ? [(total === 0 ? 'no_records_published' : 'no_match') as Limit] : [])], published: n, published_without_words: without_words,
      published_without_sector_filter: withoutSectorFilter, by_jurisdiction, by_year, without_year: no_year, records, page, page_size: size, fields, provenance: provenanceOf(a, at) });
  }
  // A database asked for that is not listed (or does not exist) is named, never silently dropped.
  const not_available = q.datasets.filter((id) => !all.some((x) => x.d.id === id));
  return {
    generated_at: at, query: { ...q, jurisdictions: jurisdictions.map((j) => j.code) }, jurisdictions,
    sectors: q.sectors.map((s) => sectorOf(s)).filter(Boolean).map((s) => ({ code: s!.code, label: s!.label, note: s!.note ?? null })),
    words_applied: !!ts, datasets: blocks, not_available,
    notes: { published_only: NOTES.published_only, absence: NOTES.absence, not_ranking: NOTES.not_ranking, coverage_change: NOTES.coverage_change, confirmed_links_only: NOTES.confirmed_links_only },
  };
}

function snippetOf(s: unknown): string | null {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  if (t.length <= 280) return t;
  const cut = t.slice(0, 279), sp = cut.lastIndexOf(' ');
  return `${(sp > 140 ? cut.slice(0, sp) : cut).replace(/[\s,;:–-]+$/, '')}…`;
}
