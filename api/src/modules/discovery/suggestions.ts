// Source suggestions (M4.10; migration 085; docs/SOURCE-REGISTRY.md §10): one list fed by every discovery path, and the
// person's decision on each — accept (a src_sources row, switched off until a person switches it on), reject, or merge
// with an existing source (only its empty fields may be filled). A suggestion is never collected and never trusted on its
// own; nothing here runs automatically except recording what a discovery rule found.
//
// Reads and writes the registry tables and the legacy suggestion table in SQL only (boundary rule R4); creating and
// editing a source goes through the registry's own functions, so the write-through rules and the history apply.
import type { Db } from '../../db.js';
import { publicHttpUrl } from '../../core/http.js';
import { SourceError, createSource, editSource, editableFields, type SourceCreate } from '../sources/registry.js';
import { CATEGORIES, CONNECTORS, SOURCE_DATASETS, collectable } from '../sources/vocab.js';
import { suggestionKey, hostOf, officialHost, countryOfHost, classifyAddress } from './rules.js';

export const METHODS = {
  hub_link: 'Official site linked from a page the Hub crawler read',
  hub_wikidata: 'Country institution, press or AI organisation found on Wikidata',
  hub_press: 'Outlet that keeps appearing in a country\'s press-search results',
  news_discovery: 'Domain that keeps reporting assessed news stories',
  document_link: 'Address named in a document collected from an official source',
  rss_autodiscovery: 'Feed declared by a site (<link rel="alternate">)',
  sitemap: 'Sitemap declared in robots.txt or at /sitemap.xml',
  url_pattern: 'Publication page found by fixed URL and link-text patterns',
  open_data_catalogue: 'Dataset found in a free open-data catalogue (CKAN or Socrata)',
  manual: 'Added by a person',
} as const;
export type Method = keyof typeof METHODS;
export const KINDS = { website: 'Website', feed: 'RSS or Atom feed', sitemap: 'Sitemap', publication_page: 'Publication page', dataset: 'Dataset', api: 'API', catalogue: 'Open-data catalogue' } as const;
export type Kind = keyof typeof KINDS;

export interface SuggestionInput {
  url: string; name?: string | null; kind?: Kind; connector?: string | null; feed_url?: string | null; data_url?: string | null; api_url?: string | null;
  country?: string | null; jurisdiction?: string | null; category?: string | null; datasets?: string[]; languages?: string[];
  official?: boolean | null; official_basis?: string | null; licence?: string | null; licence_basis?: string | null;
  method: Method; rule?: string | null; evidence?: { found_on?: string | null; text?: string | null; detail?: string | null };
  origin_ref?: string | null;
  /** The address is already a registered (switched-off) row and the suggestion is to take it up (news discovery). */
  registeredId?: string | null;
}

/** The registered addresses, by suggestion key and by site, built once per run. */
export interface RegistryIndex { keys: Map<string, string>; sites: Map<string, string> }
export async function registryIndex(db: Db): Promise<RegistryIndex> {
  const keys = new Map<string, string>(), sites = new Map<string, string>();
  for (const r of (await db.query<any>(`SELECT id, website, feed_url, api_url, data_url, official FROM src_sources ORDER BY official DESC, id`)).rows) {
    for (const u of [r.website, r.feed_url, r.api_url, r.data_url]) {
      if (!u) continue;
      const k = suggestionKey(u);
      if (k && !keys.has(k)) keys.set(k, r.id);
      const h = hostOf(u);
      if (h && !sites.has(h) && !/gdeltproject\.org$/.test(h)) sites.set(h, r.id);
    }
  }
  return { keys, sites };
}

const COUNTRY = /^([A-Z]{2}|EU|INT)$/;
const union = (a: string[] | null | undefined, b: string[] | null | undefined) => [...new Set([...(a ?? []), ...(b ?? [])].filter(Boolean))];
const DATASETS = new Set<string>(SOURCE_DATASETS);

export type RecordResult = { id: number; created: boolean } | { skipped: 'invalid' | 'not_public' | 'already_registered'; source_id?: string };

/** Records what a discovery rule found. Idempotent per address: a second finding adds its evidence and method. */
export async function recordSuggestion(db: Db, s: SuggestionInput, index?: RegistryIndex): Promise<RecordResult> {
  const key = suggestionKey(s.url);
  if (!key) return { skipped: 'invalid' };
  if (!publicHttpUrl(s.url)) return { skipped: 'not_public' };
  const idx = index ?? await registryIndex(db);
  const host = hostOf(s.url);
  let matched: string | null = s.registeredId ?? null;
  if (!s.registeredId) {
    const exact = idx.keys.get(key);
    if (exact) return { skipped: 'already_registered', source_id: exact };
    const site = idx.sites.get(host);
    let path = '/';
    try { path = new URL(s.url).pathname; } catch { /* checked above */ }
    // A site whose home page is already registered is not suggested again; its feeds and pages are (as a merge candidate).
    if (site && (s.kind ?? 'website') === 'website' && (path === '/' || path === '')) return { skipped: 'already_registered', source_id: site };
    matched = site ?? null;
  }
  const off = officialHost(host);
  const cls = s.category ? null : classifyAddress(s.url, `${s.name ?? ''} ${s.evidence?.text ?? ''}`);
  const country = s.country && COUNTRY.test(s.country) ? s.country : countryOfHost(host);
  const category = s.category && s.category in CATEGORIES ? s.category : cls?.category ?? null;
  const datasets = union(s.datasets, cls?.datasets).filter((d) => DATASETS.has(d));
  const rules = [s.rule, cls?.rule].filter(Boolean) as string[];
  const ev = { method: s.method, rule: s.rule ?? cls?.rule ?? null, found_on: s.evidence?.found_on ?? null, text: s.evidence?.text?.slice(0, 300) ?? null,
    detail: s.evidence?.detail?.slice(0, 500) ?? null, at: new Date().toISOString() };
  const cur = (await db.query<any>(`SELECT * FROM src_suggestions WHERE url_key = $1`, [key])).rows[0];
  if (!cur) {
    const r = await db.query<{ id: string }>(`INSERT INTO src_suggestions (url, url_key, domain, name, kind, connector, feed_url, data_url, api_url, country, jurisdiction, category, datasets, languages,
        official, official_basis, found_by, rules, evidence, licence, licence_basis, matched_source_id, match_kind, origin_refs)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::jsonb,$20,$21,$22,$23,$24) ON CONFLICT (url_key) DO NOTHING RETURNING id`,
      [s.url, key, host, s.name?.slice(0, 300) || null, s.kind ?? 'website', s.connector && s.connector in CONNECTORS ? s.connector : null, s.feed_url ?? null, s.data_url ?? null, s.api_url ?? null,
        country, s.jurisdiction ?? country, category, datasets, s.languages ?? [], s.official ?? off.official,
        s.official_basis ?? off.basis, [s.method], rules, JSON.stringify([ev]), s.licence ?? null, s.licence_basis ?? null, matched, matched ? 'same_site' : null, s.origin_ref ? [s.origin_ref] : []]);
    if (r.rows[0]) return { id: Number(r.rows[0].id), created: true };
    return recordSuggestion(db, s, idx);   // a parallel run inserted it first
  }
  const evidence: any[] = Array.isArray(cur.evidence) ? cur.evidence : [];
  const repeat = evidence.some((e) => e.method === ev.method && (e.found_on ?? null) === ev.found_on && (e.rule ?? null) === ev.rule);
  const nextEvidence = repeat ? evidence : [ev, ...evidence].slice(0, 20);
  await db.query(`UPDATE src_suggestions SET found_by = $2, rules = $3, evidence = $4::jsonb, seen = seen + $5, last_seen_at = now(), updated_at = now(),
      name = coalesce(name, $6), country = coalesce(country, $7), jurisdiction = coalesce(jurisdiction, $7), category = coalesce(category, $8), datasets = $9, languages = $10,
      licence = coalesce(licence, $11), licence_basis = coalesce(licence_basis, $12), matched_source_id = coalesce(matched_source_id, $13),
      match_kind = coalesce(match_kind, CASE WHEN $13::text IS NOT NULL THEN 'same_site' END), origin_refs = $14,
      feed_url = coalesce(feed_url, $15), data_url = coalesce(data_url, $16), api_url = coalesce(api_url, $17), connector = coalesce(connector, $18)
    WHERE id = $1`,
    [cur.id, union(cur.found_by, [s.method]), union(cur.rules, rules), JSON.stringify(nextEvidence), repeat ? 0 : 1, s.name?.slice(0, 300) || null, country, category,
      union(cur.datasets, datasets), union(cur.languages, s.languages), s.licence ?? null, s.licence_basis ?? null, matched, union(cur.origin_refs, s.origin_ref ? [s.origin_ref] : []),
      s.feed_url ?? null, s.data_url ?? null, s.api_url ?? null, s.connector && s.connector in CONNECTORS ? s.connector : null]);
  return { id: Number(cur.id), created: false };
}

// ------------------------------------------------------------------ reading

const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());
const like = (q: string) => `%${q.replace(/[%_\\]/g, (m) => '\\' + m)}%`;
const shape = (r: any) => ({ ...r, id: Number(r.id), first_seen_at: iso(r.first_seen_at), last_seen_at: iso(r.last_seen_at), decided_at: iso(r.decided_at), probed_at: iso(r.probed_at),
  robots_checked_at: iso(r.robots_checked_at), created_at: iso(r.created_at), updated_at: iso(r.updated_at) });

export interface SuggestionQuery { status?: string; country?: string; method?: string; kind?: string; dataset?: string; official?: string; free?: string; q?: string; page?: string }
export const SUGGESTION_PAGE = 50;
export async function listSuggestions(db: Db, q: SuggestionQuery) {
  const w: string[] = [], p: unknown[] = [];
  const add = (sql: string, v: unknown) => { p.push(v); w.push(sql.replace('?', `$${p.length}`)); };
  add('s.status = ?', ['pending', 'accepted', 'rejected', 'merged'].includes(q.status ?? '') ? q.status : 'pending');
  if (q.country && COUNTRY.test(q.country)) add('s.country = ?', q.country);
  if (q.country === 'none') w.push('s.country IS NULL');
  if (q.method && q.method in METHODS) add('? = ANY(s.found_by)', q.method);
  if (q.kind && q.kind in KINDS) add('s.kind = ?', q.kind);
  if (q.dataset && DATASETS.has(q.dataset)) add('? = ANY(s.datasets)', q.dataset);
  if (q.official === 'yes') w.push('s.official'); else if (q.official === 'no') w.push('NOT coalesce(s.official, false)');
  if (q.free && ['yes', 'no', 'unknown'].includes(q.free)) add('s.free_public = ?', q.free);
  if (q.q && q.q.trim().length >= 2) { p.push(like(q.q.trim().slice(0, 80))); w.push(`(s.url ILIKE $${p.length} OR s.name ILIKE $${p.length} OR s.domain ILIKE $${p.length})`); }
  const where = w.join(' AND ');
  const page = Math.max(1, Number(q.page) || 1);
  const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM src_suggestions s WHERE ${where}`, p)).rows[0]!.n;
  const rows = (await db.query<any>(`SELECT s.*, c.name AS country_name, m.name AS matched_source_name FROM src_suggestions s LEFT JOIN countries c ON c.code = s.country
      LEFT JOIN src_sources m ON m.id = s.matched_source_id WHERE ${where} ORDER BY coalesce(s.official, false) DESC, s.seen DESC, s.last_seen_at DESC, s.id LIMIT ${SUGGESTION_PAGE} OFFSET ${(page - 1) * SUGGESTION_PAGE}`, p)).rows;
  const counts = (await db.query<any>(`SELECT status, count(*)::int AS n FROM src_suggestions GROUP BY status`)).rows;
  const byMethod = (await db.query<any>(`SELECT m AS method, count(*)::int AS n FROM src_suggestions, unnest(found_by) m WHERE status = 'pending' GROUP BY m ORDER BY m`)).rows;
  return { items: rows.map(shape), total, page, pageSize: SUGGESTION_PAGE, counts: Object.fromEntries(counts.map((c) => [c.status, c.n])), by_method: byMethod };
}

export async function getSuggestion(db: Db, id: number) {
  const r = (await db.query<any>(`SELECT s.*, c.name AS country_name FROM src_suggestions s LEFT JOIN countries c ON c.code = s.country WHERE s.id = $1`, [id])).rows[0];
  if (!r) return null;
  // Registered sources on the same site or of the same institution: the merge candidates.
  const same = (await db.query<any>(`SELECT id, name, country, category, official, website, feed_url, enabled, trusted, datasets FROM src_sources
      WHERE id = $1 OR website ILIKE $2 OR feed_url ILIKE $2 OR api_url ILIKE $2 OR data_url ILIKE $2 ORDER BY (id = $1) DESC, official DESC, id LIMIT 10`,
    [r.matched_source_id ?? '', `%://${r.domain}%`.replace(/[_]/g, '\\_')])).rows;
  const www = (await db.query<any>(`SELECT id, name, country, category, official, website, feed_url, enabled, trusted, datasets FROM src_sources WHERE website ILIKE $1 OR feed_url ILIKE $1 LIMIT 10`,
    [`%://www.${r.domain}%`])).rows;
  const seen = new Set<string>();
  const candidates = [...same, ...www].filter((x) => !seen.has(x.id) && seen.add(x.id));
  const source = r.source_id ? (await db.query<any>(`SELECT id, name, enabled, trusted FROM src_sources WHERE id = $1`, [r.source_id])).rows[0] ?? null : null;
  return { suggestion: shape(r), merge_candidates: candidates, source };
}

// ------------------------------------------------------------------ decisions (a person; class C)

export class SuggestionError extends SourceError {}
type Actor = { name: string; role: string };

async function pending(db: Db, id: number, lock = true) {
  const s = (await db.query<any>(`SELECT * FROM src_suggestions WHERE id = $1${lock ? ' FOR UPDATE' : ''}`, [id])).rows[0];
  if (!s) throw new SuggestionError('not_found', 404);
  if (s.status !== 'pending') throw new SuggestionError('already_decided', 409, `This suggestion was already ${s.status}.`);
  return s;
}
/** Keeps the earlier Hub suggestion list (intel_source_suggestions) in step with a decision taken here. */
async function legacyDecided(db: Db, s: any, status: 'added' | 'dismissed', actor: string) {
  const ids = (s.origin_refs as string[]).filter((r) => r.startsWith('intel_source_suggestions:')).map((r) => Number(r.split(':')[1])).filter(Number.isFinite);
  if (ids.length) await db.query(`UPDATE intel_source_suggestions SET status = $2, decided_by = $3 WHERE id = ANY($1::bigint[]) AND status = 'pending'`, [ids, status, actor]);
}

const DEFAULT_CONNECTOR: Record<string, string> = { feed: 'rss', sitemap: 'sitemap', publication_page: 'html_listing', website: 'html_listing', api: 'api_json', catalogue: 'ckan' };
function connectorOf(s: any): string {
  if (s.connector && s.connector in CONNECTORS) return s.connector;
  if (s.kind === 'dataset') {
    const u = String(s.data_url ?? s.url).toLowerCase();
    return /\.csv(\?|$)/.test(u) ? 'csv' : /\.xlsx(\?|$)/.test(u) ? 'xlsx' : /\.xml(\?|$)/.test(u) ? 'xml' : /\.json(\?|$)|\/resource\//.test(u) ? 'json' : 'html_page';
  }
  return DEFAULT_CONNECTOR[s.kind] ?? 'html_listing';
}

export interface AcceptOptions { name?: string; category?: string; country?: string | null; datasets?: string[]; connector?: string; note?: string | null }
/** Accept: a new registry row, switched off, from the suggestion's address, findings and evidence. */
// The registry's createSource and editSource run their own transaction (node-postgres refuses a nested one), so they are
// called first and the decision is recorded after, claiming the suggestion only while it is still pending. If another
// person decided it in between, the source just created stays registered, switched off, and the call answers 409.
export async function acceptSuggestion(outer: Db, id: number, actor: Actor, areas: Record<string, readonly string[]>, o: AcceptOptions = {}) {
  {
    const s = await pending(outer, id, false);
    const datasets = (o.datasets?.length ? o.datasets : s.datasets as string[]).filter((d) => DATASETS.has(d));
    if (!datasets.length) throw new SuggestionError('datasets_required', 400, 'Choose the dataset(s) this source would feed.');
    const category = o.category && o.category in CATEGORIES ? o.category : s.category && s.category in CATEGORIES ? s.category : 'other';
    const connector = o.connector && o.connector in CONNECTORS ? o.connector : connectorOf(s);
    let origin = s.url;
    try { origin = new URL(s.url).origin + '/'; } catch { /* keep */ }
    const website = s.kind === 'feed' || s.kind === 'sitemap' || s.kind === 'api' ? origin : s.url;
    const found = (s.found_by as string[]).map((m) => (METHODS as Record<string, string>)[m] ?? m).join('; ');
    const create: SourceCreate = {
      name: (o.name || s.name || s.domain).slice(0, 300), category: category as any, datasets: datasets as any, connector: connector as any,
      country: o.country !== undefined ? o.country : s.country, jurisdiction: s.jurisdiction ?? null, institution: null, owner: null, website,
      feed_url: s.kind === 'feed' ? s.url : s.feed_url ?? null, data_url: s.kind === 'dataset' ? s.data_url ?? s.url : s.data_url ?? null, api_url: s.kind === 'api' ? s.url : s.api_url ?? null,
      languages: (s.languages as string[]).filter((l) => /^[a-z]{2,3}$/.test(l)).slice(0, 20), official: !!s.official,
      access: (s.access && ['public', 'free_registration', 'not_collected_paid', 'not_collected_terms', 'not_collected_robots', 'not_collected_login', 'not_collected_technical', 'not_collected_scope'].includes(s.access) ? s.access : 'public') as any,
      access_note: s.free_public === 'no' ? s.free_public_basis ?? null : null,
      licence: s.licence ?? null, terms_note: [s.terms_url ? `Terms page: ${s.terms_url}` : null, s.terms_note].filter(Boolean).join(' · ') || null,
      robots_policy: s.robots_status === 'not_checked' ? null : `robots.txt ${s.robots_status}${s.robots_checked_at ? ` (checked ${new Date(s.robots_checked_at).toISOString().slice(0, 10)})` : ''}`,
      notes: `From source suggestion #${s.id} (${found}).${o.note ? ` ${o.note}` : ''}`.slice(0, 4000),
      enabled: false, trusted: true,
      reason: `accepted from source suggestion #${s.id}; switched off until a person switches it on`,
    };
    const r = await createSource(outer, create, actor, areas);
    return outer.transaction(async (db) => {
      // createSource may switch a collector on when asked; a suggestion never is.
      await db.query(`UPDATE src_sources SET enabled = false WHERE id = $1 AND enabled`, [r.id]);
      if (r.origin === 'news_sources') await db.query(`UPDATE news_sources SET active = false WHERE id = $1`, [r.id]);
      if (r.origin === 'im_feeds') await db.query(`UPDATE im_feeds SET enabled = false, disabled_reason = 'Accepted from a source suggestion; switch on in the source registry.' WHERE id = $1`, [r.id]);
      const claimed = await db.query(`UPDATE src_suggestions SET status = 'accepted', decided_by = $2, decided_at = now(), decision_note = $3, source_id = $4, updated_at = now() WHERE id = $1 AND status = 'pending' RETURNING id`, [s.id, actor.name, o.note ?? null, r.id]);
      if (!claimed.rows.length) throw new SuggestionError('already_decided', 409, `Decided by someone else meanwhile; the source ${r.id} was registered, switched off.`);
      await legacyDecided(db, s, 'added', actor.name);
      return { source_id: r.id, origin: r.origin, enabled: false, collectable: collectable(create.access ?? 'public') };
    });
  }
}

export async function rejectSuggestion(outer: Db, id: number, actor: Actor, note: string) {
  return outer.transaction(async (db) => {
    const s = await pending(db, id);
    await db.query(`UPDATE src_suggestions SET status = 'rejected', decided_by = $2, decided_at = now(), decision_note = $3, updated_at = now() WHERE id = $1`, [s.id, actor.name, note]);
    await legacyDecided(db, s, 'dismissed', actor.name);
    return { ok: true };
  });
}

/** Merge: the suggestion is the same source as a registered one. Optionally fills that source's EMPTY fields (never overwrites). */
export async function mergeSuggestion(outer: Db, id: number, sourceId: string, actor: Actor, areas: Record<string, readonly string[]>, o: { fill_empty?: boolean; note?: string | null } = {}) {
  {
    const s = await pending(outer, id, false);
    const src = (await outer.query<any>(`SELECT * FROM src_sources WHERE id = $1`, [sourceId])).rows[0];
    if (!src) throw new SuggestionError('source_not_found', 404);
    const filled: string[] = [];
    if (o.fill_empty) {
      const editable = new Set(editableFields(src.origin));
      const want: Record<string, unknown> = {};
      const put = (f: string, v: unknown) => { if (v != null && (src[f] == null || (Array.isArray(src[f]) && !src[f].length)) && editable.has(f)) want[f] = v; };
      put('feed_url', s.kind === 'feed' ? s.url : s.feed_url);
      put('data_url', s.kind === 'dataset' ? s.data_url ?? s.url : s.data_url);
      put('api_url', s.kind === 'api' ? s.url : s.api_url);
      put('website', s.kind === 'website' ? s.url : null);
      put('languages', (s.languages as string[]).length ? s.languages : null);
      put('licence', s.licence);
      put('country', s.country);
      if (Object.keys(want).length) {
        const changes = await editSource(outer, sourceId, { ...want, reason: `filled from source suggestion #${s.id} (empty fields only)` } as any, actor, areas);
        filled.push(...Object.keys(changes));
      }
    }
    return outer.transaction(async (db) => {
      const claimed = await db.query(`UPDATE src_suggestions SET status = 'merged', decided_by = $2, decided_at = now(), decision_note = $3, source_id = $4, updated_at = now() WHERE id = $1 AND status = 'pending' RETURNING id`, [s.id, actor.name, o.note ?? null, sourceId]);
      if (!claimed.rows.length) throw new SuggestionError('already_decided', 409, 'Decided by someone else meanwhile.');
      await db.query(`INSERT INTO src_changes (source_id, actor, action, note) VALUES ($1,$2,'suggestion_merged',$3)`,
        [sourceId, actor.name, `source suggestion #${s.id} (${s.url}) merged into this source${filled.length ? `; filled: ${filled.join(', ')}` : ''}`]);
      await legacyDecided(db, s, 'added', actor.name);
      return { source_id: sourceId, filled };
    });
  }
}
