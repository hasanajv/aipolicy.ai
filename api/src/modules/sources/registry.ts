// The central source registry: reading (admin list and detail, public list) and editing (M1.6).
//
// Field ownership (docs/SOURCE-REGISTRY.md §3). A connector table (news_sources, im_feeds, algo_sources) stays the
// configuration its collector reads. An edit here writes the fields that table owns through to it, in the same
// transaction, and marks a news source managed_in_admin so the JSON seed files no longer overwrite it. Fields only the
// registry has (access, licence, terms, robots policy, rate limit, owner, notes, tier override, …) are stored here
// and never overwritten by the sync. Every write leaves a src_changes row; the route adds the activity-log line.
import { z } from 'zod';
import type { Db } from '../../db.js';
import { httpUrl } from '../../core/url.js';
import { ACCESS, CATEGORIES, CONNECTORS, RAW_STORAGE, SOURCE_DATASETS, collectable, accessLabel, sameValue as same, OFFICIAL_CATEGORIES, type Category } from './vocab.js';
import { GENERIC_CONFIG } from '../connectors/generic.js';
import { configurableMethods } from '../connectors/registry.js';

export class SourceError extends Error {
  constructor(public readonly code: string, public readonly status: 400 | 403 | 404 | 409 = 400, message?: string) { super(message ?? code); }
}

// ------------------------------------------------------------------ permissions

/** Which admin area's roles may edit a source feeding a dataset (auth.ts AREAS). Other datasets: admins only. */
export const DATASET_AREA: Record<string, 'news' | 'hub' | 'reports'> = {
  news: 'news', 'law-and-standards': 'hub', 'algorithm-register': 'hub', 'incident-map': 'reports', 'bias-registry': 'reports',
};
/** A role may edit a source when every dataset it feeds belongs to an area of that role. Admins may edit every source. */
export function canEdit(role: string, datasets: string[], areas: Record<string, readonly string[]>): boolean {
  if (role === 'admin') return true;
  if (!datasets.length) return false;
  return datasets.every((d) => { const a = DATASET_AREA[d]; return !!a && (areas[a] ?? []).includes(role); });
}

// ------------------------------------------------------------------ validation

const COUNTRY = /^([A-Z]{2}|EU|INT)$/;
const url = z.string().trim().max(2000).nullable().optional().transform((v, ctx) => {
  if (v == null || v === '') return v === '' ? null : v;
  const u = httpUrl(v);
  if (!u) { ctx.addIssue({ code: 'custom', message: 'not a public http(s) address' }); return z.NEVER; }
  return u;
});
const text = (max: number) => z.string().trim().max(max).nullable().optional().transform((v) => (v === '' ? null : v));
const enumOf = <T extends Record<string, unknown>>(o: T) => z.enum(Object.keys(o) as [keyof T & string, ...(keyof T & string)[]]);

export const editSchema = z.object({
  name: z.string().trim().min(2).max(300).optional(),
  country: z.string().trim().toUpperCase().regex(COUNTRY).nullable().optional(),
  jurisdiction: text(60),
  institution: text(300),
  category: enumOf(CATEGORIES).optional(),
  official: z.boolean().optional(),
  authority_tier: z.number().int().min(1).max(4).optional(),
  website: url, api_url: url, feed_url: url, data_url: url,
  languages: z.array(z.string().trim().toLowerCase().regex(/^[a-z]{2,3}$/)).max(20).optional(),
  datasets: z.array(z.enum(SOURCE_DATASETS)).min(1).max(12).optional(),
  connector: enumOf(CONNECTORS).optional(),
  /** Settings of the generic connector, incl. the field mapping of tabular data (modules/connectors/generic.ts). */
  connector_config: GENERIC_CONFIG.optional(),
  raw_storage: enumOf(RAW_STORAGE).optional(),
  access: enumOf(ACCESS).optional(),
  access_note: text(2000),
  licence: text(500),
  terms_note: text(2000),
  robots_policy: text(1000),
  rate_limit_per_min: z.number().int().min(1).max(10_000).nullable().optional(),
  auth_secret_name: z.string().trim().regex(/^[A-Z][A-Z0-9_]{1,63}$/).nullable().optional(),
  frequency_hours: z.number().int().min(1).max(24 * 366).nullable().optional(),
  priority: z.number().int().min(1).max(9).optional(),
  trusted: z.boolean().optional(),
  owner: text(200),
  notes: text(4000),
  reason: text(500),   // why: stored with the change
}).strict();
export type SourceEdit = z.infer<typeof editSchema>;
export const createSchema = editSchema.extend({
  name: z.string().trim().min(2).max(300),
  category: enumOf(CATEGORIES),
  datasets: z.array(z.enum(SOURCE_DATASETS)).min(1).max(12),
  connector: enumOf(CONNECTORS),
  enabled: z.boolean().optional(),
}).strict();
export type SourceCreate = z.infer<typeof createSchema>;

/** Fields only the registry holds (a person setting one makes the row managed_in_registry). */
const REGISTRY_ONLY = ['category', 'official', 'authority_tier', 'access', 'access_note', 'licence', 'terms_note', 'raw_storage', 'robots_policy', 'rate_limit_per_min', 'auth_secret_name', 'trusted', 'owner', 'notes'] as const;
/** Fields each connector table owns and an edit writes through to it. Everything else of that origin is read-only here. */
const WRITE_THROUGH: Record<string, readonly string[]> = {
  news_sources: ['name', 'website', 'feed_url', 'country', 'jurisdiction', 'institution', 'languages', 'frequency_hours', 'priority'],
  im_feeds: ['name', 'feed_url', 'country', 'institution', 'languages'],
  algo_sources: [],
  code: [],
  registry: ['name', 'country', 'jurisdiction', 'institution', 'website', 'api_url', 'feed_url', 'data_url', 'languages', 'datasets', 'connector', 'connector_config', 'frequency_hours', 'priority'],
};
/** Fields a connector table owns but the registry may not change (shown read-only in the admin). */
export function editableFields(origin: string): string[] {
  const own = origin === 'news_sources' || origin === 'im_feeds' || origin === 'algo_sources' || origin === 'code' ? origin : 'registry';
  const licence = own === 'algo_sources' ? REGISTRY_ONLY.filter((f) => f !== 'licence') : REGISTRY_ONLY;
  return [...WRITE_THROUGH[own]!, ...licence];
}

// ------------------------------------------------------------------ reading

const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());
const like = (q: string) => `%${q.replace(/[%_\\]/g, (m) => '\\' + m)}%`;
export const PAGE = 50;

export interface ListQuery { q?: string; dataset?: string; country?: string; category?: string; access?: string; origin?: string; connector?: string;
  enabled?: string; tier?: string; trusted?: string; health?: string; page?: string; sort?: string }

function where(q: ListQuery) {
  const w: string[] = [];
  const p: unknown[] = [];
  const add = (sql: string, v: unknown) => { p.push(v); w.push(sql.replace('?', `$${p.length}`)); };
  if (q.q && q.q.trim().length >= 2) add(`(aip_fold(s.name || ' ' || s.id || ' ' || coalesce(s.institution,'') || ' ' || coalesce(s.website,'') || ' ' || coalesce(s.feed_url,'')) LIKE aip_fold(?))`, like(q.q.trim().slice(0, 100)));
  if (q.dataset && (SOURCE_DATASETS as readonly string[]).includes(q.dataset)) add(`? = ANY(s.datasets)`, q.dataset);
  if (q.country && COUNTRY.test(q.country)) add(`s.country = ?`, q.country);
  if (q.category && q.category in CATEGORIES) add(`s.category = ?`, q.category);
  if (q.access === 'not_collected') w.push(`s.access NOT IN ('public','free_registration')`);
  else if (q.access && q.access in ACCESS) add(`s.access = ?`, q.access);
  if (q.origin && ['news_sources', 'algo_sources', 'im_feeds', 'code', 'registry'].includes(q.origin)) add(`s.origin = ?`, q.origin);
  if (q.connector && q.connector in CONNECTORS) add(`s.connector = ?`, q.connector);
  if (q.enabled === '1') w.push('s.enabled'); else if (q.enabled === '0') w.push('NOT s.enabled');
  if (q.tier && /^[1-4]$/.test(q.tier)) add(`s.authority_tier = ?`, Number(q.tier));
  if (q.trusted === '0') w.push('NOT s.trusted');
  if (q.health === 'failing') w.push(`(s.enabled AND (s.consecutive_failures > 0 OR s.last_error IS NOT NULL OR s.last_status IN ('error','failed') OR (s.reliability IS NOT NULL AND s.reliability < 0.5)))`);
  if (q.health === 'never') w.push(`(s.enabled AND s.last_success_at IS NULL)`);
  if (q.health === 'missing') w.push('s.legacy_missing_at IS NOT NULL');
  return { sql: w.length ? `WHERE ${w.join(' AND ')}` : '', params: p };
}

const LIST_COLS = `s.id, s.name, s.country, s.jurisdiction, s.institution, s.category, s.official, s.authority_tier, s.authority_basis, s.native_labels, s.website, s.feed_url, s.api_url, s.data_url,
  s.languages, s.datasets, s.connector, s.collection, s.access, s.access_note, s.licence, s.frequency_hours, s.priority, s.enabled, s.trusted, s.last_attempt_at, s.last_success_at,
  s.last_status, s.last_error, s.reliability, s.origin, s.legacy_table, s.legacy_id, s.legacy_missing_at, s.managed_in_registry, s.updated_at, s.synced_at, s.connector_config`;

const shapeRow = (r: any) => ({ ...r, access_label: accessLabel(r.access), last_attempt_at: iso(r.last_attempt_at), last_success_at: iso(r.last_success_at),
  legacy_missing_at: iso(r.legacy_missing_at), updated_at: iso(r.updated_at), synced_at: iso(r.synced_at), created_at: iso(r.created_at),
  members: r.connector_config?.family?.members ?? undefined });

export async function listSources(db: Db, q: ListQuery) {
  const { sql, params } = where(q);
  const page = Math.max(1, Math.min(1000, Number(q.page) || 1));
  const order = q.sort === 'country' ? 's.country NULLS LAST, s.name' : q.sort === 'tier' ? 's.authority_tier, s.name' : q.sort === 'recent' ? 's.updated_at DESC, s.name' : q.sort === 'health' ? 's.reliability NULLS LAST, s.consecutive_failures DESC, s.name' : 'lower(s.name), s.id';
  const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM src_sources s ${sql}`, params)).rows[0]!.n;
  const rows = (await db.query<any>(`SELECT ${LIST_COLS} FROM src_sources s ${sql} ORDER BY ${order} LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`, params)).rows;
  const facet = async (col: string) => Object.fromEntries((await db.query<{ k: string; n: number }>(`SELECT ${col} AS k, count(*)::int AS n FROM src_sources GROUP BY 1 ORDER BY 2 DESC`)).rows.map((r) => [r.k, r.n]));
  const summary = (await db.query<any>(`SELECT count(*)::int AS total, count(*) FILTER (WHERE enabled)::int AS enabled, count(*) FILTER (WHERE access NOT IN ('public','free_registration'))::int AS not_collected,
      count(*) FILTER (WHERE access = 'not_collected_paid')::int AS paid, count(*) FILTER (WHERE NOT trusted)::int AS untrusted, count(*) FILTER (WHERE legacy_missing_at IS NOT NULL)::int AS missing,
      count(*) FILTER (WHERE enabled AND (consecutive_failures > 0 OR last_error IS NOT NULL OR last_status IN ('error','failed')))::int AS failing, max(synced_at) AS last_sync FROM src_sources`)).rows[0];
  const datasets = Object.fromEntries((await db.query<{ k: string; n: number }>(`SELECT d AS k, count(*)::int AS n FROM src_sources, unnest(datasets) d GROUP BY 1 ORDER BY 2 DESC`)).rows.map((r) => [r.k, r.n]));
  return { items: rows.map(shapeRow), total, page, pageSize: PAGE,
    facets: { origin: await facet('origin'), access: await facet('access'), category: await facet('category'), tier: await facet('authority_tier'), connector: await facet('connector'), datasets },
    summary: { ...summary, last_sync: iso(summary.last_sync) } };
}

export async function getSource(db: Db, id: string) {
  const r = (await db.query<any>(`SELECT *, licence_checked_on::text AS licence_checked_on_text FROM src_sources WHERE id = $1`, [id])).rows[0];
  if (!r) return null;
  r.licence_checked_on = r.licence_checked_on_text ?? null;
  delete r.licence_checked_on_text;
  const changes = (await db.query<any>(`SELECT id, at, actor, action, changes, note FROM src_changes WHERE source_id = $1 ORDER BY at DESC, id DESC LIMIT 100`, [id])).rows.map((c) => ({ ...c, at: iso(c.at) }));
  const attempts = (await db.query<any>(`SELECT id, kind, started_at, finished_at, ok, url, http_status, error_class, message, content_type, bytes, ms, actor FROM src_attempts WHERE source_id = $1 ORDER BY started_at DESC, id DESC LIMIT 30`, [id]))
    .rows.map((a) => ({ ...a, started_at: iso(a.started_at), finished_at: iso(a.finished_at) }));
  // The collector's own history, where it keeps one.
  const collector = r.legacy_table === 'news_sources'
    ? (await db.query<any>(`SELECT ok, http_status, message, found, new_docs, changed, at FROM intel_source_events WHERE source_id = $1 ORDER BY at DESC LIMIT 30`, [r.legacy_id])).rows.map((e) => ({ ...e, at: iso(e.at) }))
    : r.legacy_table === 'algo_sources'
      ? (await db.query<any>(`SELECT actor, action, at FROM algo_admin_log WHERE source_id = $1 ORDER BY at DESC LIMIT 30`, [r.legacy_id])).rows.map((e) => ({ ...e, at: iso(e.at) }))
      : [];
  const members = r.connector_config?.family ? (await db.query<any>(`SELECT id, name, country, active, last_success_at FROM news_sources WHERE registry_id = $1 ORDER BY id LIMIT 300`, [id])).rows.map((m) => ({ ...m, last_success_at: iso(m.last_success_at) })) : [];
  return { source: { ...shapeRow(r), editable: editableFields(r.origin) }, changes, attempts, collector, members };
}

// ------------------------------------------------------------------ public list (non-sensitive fields only)

/** The fields /v1/sources may show. Notes, owner, terms and robots notes, rate limits, secret names, connector
 *  settings, legacy ids and error texts are internal. Untrusted (discovered, not yet reviewed) and internal sources
  are not listed; a source is listed only for the datasets that are listed publicly (ds_datasets.public), the ids of every
  other dataset are removed, and a source that feeds no listed dataset is hidden. */
export async function publicSources(db: Db, q: { id?: string; q?: string; dataset?: string; country?: string; category?: string; access?: string; page?: string }) {
  // Only datasets listed publicly (ds_datasets.public = true): the sources of a planned observatory, and of one that is in
  // development but not yet listed (its pages unpublished), are not shown, nor its id in a source's list. News and aipolicy
  // Monthly are publications, not listed datasets, but their sources are public (kind 'publication'). A source tied to no dataset
  // was never listed and still is not.
  const pub = (await db.query<{ id: string }>(`SELECT id FROM ds_datasets WHERE public OR (kind = 'publication' AND status <> 'planned')`)).rows.map((r) => r.id);
  const w = [`s.trusted`, `s.category <> 'internal'`, `s.legacy_missing_at IS NULL`, `s.datasets && $1::text[]`];
  const p: unknown[] = [pub];
  if (q.id) { p.push(q.id); w.push(`s.id = $${p.length}`); }
  if (q.q && q.q.trim().length >= 2) { p.push(like(q.q.trim().slice(0, 100))); w.push(`aip_fold(s.name || ' ' || coalesce(s.institution,'')) LIKE aip_fold($${p.length})`); }
  if (q.dataset && pub.includes(q.dataset)) { p.push(q.dataset); w.push(`$${p.length} = ANY(s.datasets)`); }
  if (q.country && COUNTRY.test(q.country)) { p.push(q.country); w.push(`s.country = $${p.length}`); }
  if (q.category && q.category in CATEGORIES && q.category !== 'internal') { p.push(q.category); w.push(`s.category = $${p.length}`); }
  if (q.access === 'not_collected') w.push(`s.access NOT IN ('public','free_registration')`);
  else if (q.access && q.access in ACCESS) { p.push(q.access); w.push(`s.access = $${p.length}`); }
  const page = Math.max(1, Math.min(1000, Number(q.page) || 1));
  const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM src_sources s WHERE ${w.join(' AND ')}`, p)).rows[0]!.n;
  const rows = (await db.query<any>(`SELECT s.id, s.name, s.country, s.jurisdiction, s.institution, s.category, s.official, s.authority_tier, s.website, s.feed_url, s.api_url, s.data_url,
      s.languages, s.datasets, s.connector, s.collection, s.access, s.licence, s.frequency_hours, s.enabled, s.last_success_at, s.connector_config->'family'->>'members' AS members
    FROM src_sources s WHERE ${w.join(' AND ')} ORDER BY lower(s.name), s.id LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`, p)).rows;
  return {
    items: rows.map((r) => ({ id: r.id, name: r.name, country: r.country, jurisdiction: r.jurisdiction, institution: r.institution, category: r.category, official: r.official,
      authority_tier: r.authority_tier, website: r.website, feed_url: r.feed_url, api_url: r.api_url, data_url: r.data_url, languages: r.languages,
      datasets: (r.datasets as string[]).filter((d) => pub.includes(d)), connector: r.connector, collection: r.collection, access: r.access, access_label: accessLabel(r.access),
      licence: r.licence, update_every_hours: r.frequency_hours, collecting: r.enabled, last_success_at: iso(r.last_success_at),
      ...(r.members != null ? { generated_searches: Number(r.members) } : {}) })),
    total, page, pageSize: PAGE,
  };
}

// ------------------------------------------------------------------ writing

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
const NEWS_CATEGORY: Partial<Record<Category, string>> = { igo: 'multilateral', standards_body: 'standards', search_index: 'search', register: 'government', procurement_portal: 'government', internal: 'other' };
const GRADE_OF_TIER = { 1: 'A', 2: 'B', 3: 'C', 4: 'E' } as const;

async function changeRow(db: Db, id: string, actor: string, action: string, changes: Record<string, [unknown, unknown]>, note?: string | null) {
  await db.query(`INSERT INTO src_changes (source_id, actor, action, changes, note) VALUES ($1,$2,$3,$4::jsonb,$5)`, [id, actor, action, JSON.stringify(changes), note ?? null]);
}

async function writeThrough(db: Db, table: string, legacyId: string, f: Record<string, any>) {
  if (table === 'news_sources') {
    const sets: string[] = [], p: unknown[] = [legacyId];
    const set = (col: string, v: unknown) => { p.push(v); sets.push(`${col} = $${p.length}`); };
    if ('name' in f) set('name', f.name);
    if ('website' in f && f.website) set('homepage', f.website);
    if ('feed_url' in f) set('feed_url', f.feed_url);
    if ('country' in f) { set('country', f.country); set('jurisdiction', f.jurisdiction ?? f.country); } else if ('jurisdiction' in f) set('jurisdiction', f.jurisdiction);
    if ('institution' in f) set('institution', f.institution);
    if ('languages' in f) { set('languages', f.languages); if (f.languages?.[0]) set('language', f.languages[0]); }
    if ('frequency_hours' in f && f.frequency_hours) { set('frequency_hours', f.frequency_hours); set('news_every_minutes', Math.min(f.frequency_hours * 60, 60 * 24 * 7)); }
    if ('priority' in f) set('priority', f.priority);
    if ('enabled' in f) set('active', f.enabled);
    if (sets.length) await db.query(`UPDATE news_sources SET ${sets.join(', ')}, managed_in_admin = true WHERE id = $1`, p);
  } else if (table === 'im_feeds') {
    const sets: string[] = [], p: unknown[] = [legacyId];
    const set = (col: string, v: unknown) => { p.push(v); sets.push(`${col} = $${p.length}`); };
    if ('name' in f) set('name', f.name);
    if ('feed_url' in f) {
      if (!f.feed_url) throw new SourceError('feed_url_required');
      if ((await db.query(`SELECT 1 FROM im_feeds WHERE url = $1 AND id <> $2`, [f.feed_url, legacyId])).rows.length) throw new SourceError('already_there', 409);
      set('url', f.feed_url);
    }
    if ('country' in f) set('country', f.country && /^[A-Z]{2}$/.test(f.country) ? f.country : null);
    if ('institution' in f) set('publisher', f.institution);
    if ('languages' in f) set('language', f.languages?.[0] ?? null);
    if ('enabled' in f) { set('enabled', f.enabled); set('disabled_reason', f.enabled ? null : f.disabled_reason ?? 'Switched off in the source registry.'); }
    if (sets.length) await db.query(`UPDATE im_feeds SET ${sets.join(', ')} WHERE id = $1`, p);
  } else if (table === 'algo_sources') {
    if ('enabled' in f) {
      const r = await db.query(`UPDATE algo_sources SET refresh_enabled = $2, updated_at = now() WHERE id = $1 AND refresh_mode = 'automatic' RETURNING id`, [legacyId, f.enabled]);
      if (!r.rows.length && f.enabled) throw new SourceError('no_collector', 400, 'This register source has no automatic download; it is carried forward by hand.');
      await db.query(`INSERT INTO algo_admin_log (source_id, actor, action) VALUES ($1,$2,$3)`, [legacyId, f.actor ?? 'registry', f.enabled ? 'source_refresh_on' : 'source_refresh_off']);
    }
  }
}

/** Applies an edit. Returns the field changes ({} when nothing changed). */
export async function editSource(outer: Db, id: string, edit: SourceEdit, actor: { name: string; role: string }, areas: Record<string, readonly string[]>) {
  return outer.transaction(async (db) => {
    const cur = (await db.query<any>(`SELECT * FROM src_sources WHERE id = $1 FOR UPDATE`, [id])).rows[0];
    if (!cur) throw new SourceError('not_found', 404);
    const { reason, ...fields } = edit;
    const allowed = new Set(editableFields(cur.origin));
    const refused = Object.keys(fields).filter((k) => !allowed.has(k) && !same(cur[k], (fields as any)[k]));
    if (refused.length) throw new SourceError('read_only_fields', 400, `Owned by ${cur.legacy_table ?? 'code'} and changed there: ${refused.join(', ')}`);
    const nextDatasets = (fields.datasets ?? cur.datasets) as string[];
    if (!canEdit(actor.role, cur.datasets, areas) || !canEdit(actor.role, nextDatasets, areas)) throw new SourceError('not_allowed', 403);
    const changes: Record<string, [unknown, unknown]> = {};
    for (const [k, v] of Object.entries(fields)) if (v !== undefined && !same(cur[k], v)) changes[k] = [cur[k] ?? null, v];
    if (!Object.keys(changes).length) return {};
    const next: Record<string, unknown> = Object.fromEntries(Object.entries(changes).map(([k, [, v]]) => [k, v]));
    if ('authority_tier' in next) next.authority_basis = 'manual';
    // A licence set by a person is theirs: the sync never overwrites it (licence_basis 'person'; docs/SOURCE-REGISTRY.md §11).
    if ('licence' in next) { next.licence_basis = 'person'; next.licence_checked_on = new Date().toISOString().slice(0, 10); }
    // The data-access rule: a source that may not be collected is switched off, here and in its connector table.
    const access = (next.access ?? cur.access) as string;
    if (!collectable(access) && cur.enabled) { next.enabled = false; changes.enabled = [true, false]; }
    if (Object.keys(next).some((k) => (REGISTRY_ONLY as readonly string[]).includes(k))) next.managed_in_registry = true;
    // A registry-managed source is collected by its generic connector (M4.3) when its method has one.
    if (cur.origin === 'registry' && 'connector' in next) {
      const collection = next.connector === 'manual' ? 'manual' : configurableMethods().includes(next.connector as string) ? 'automatic' : 'none';
      if (collection !== cur.collection) { next.collection = collection; changes.collection = [cur.collection, collection]; }
      if (collection !== 'automatic' && cur.enabled) { next.enabled = false; changes.enabled = [true, false]; }
    }
    if ('connector_config' in next) next.connector_config = JSON.stringify(next.connector_config);
    if (cur.legacy_table && cur.legacy_table !== 'code' && !cur.legacy_missing_at) {
      const through = Object.fromEntries(Object.entries(next).filter(([k]) => WRITE_THROUGH[cur.legacy_table]!.includes(k) || k === 'enabled'));
      if ('enabled' in through && cur.legacy_table === 'im_feeds' && !through.enabled) through.disabled_reason = `Source registry: ${accessLabel(access)}.`;
      if (Object.keys(through).length) await writeThrough(db, cur.legacy_table, cur.legacy_id, { ...through, actor: actor.name });
    }
    const keys = Object.keys(next);
    await db.query(`UPDATE src_sources SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')}, updated_at = now() WHERE id = $1`, [id, ...keys.map((k) => next[k])]);
    await changeRow(db, id, actor.name, 'edited', changes, reason);
    return changes;
  });
}

/** Switches automatic collection on or off (written through to the connector table). */
export async function setEnabled(outer: Db, id: string, enabled: boolean, actor: { name: string; role: string }, areas: Record<string, readonly string[]>, reason?: string | null) {
  return outer.transaction(async (db) => {
    const cur = (await db.query<any>(`SELECT * FROM src_sources WHERE id = $1 FOR UPDATE`, [id])).rows[0];
    if (!cur) throw new SourceError('not_found', 404);
    if (!canEdit(actor.role, cur.datasets, areas)) throw new SourceError('not_allowed', 403);
    if (cur.enabled === enabled) return { changed: false };
    if (enabled && !collectable(cur.access)) throw new SourceError('not_collectable', 400, `${accessLabel(cur.access)}: this source may not be collected.`);
    if (enabled && cur.legacy_missing_at) throw new SourceError('legacy_missing', 400);
    if (enabled && cur.origin === 'code') throw new SourceError('no_collector', 400, 'Defined in code; its collector runs on its own schedule.');
    // Registry-managed sources are collected by the generic connector of their method (M4.3), on the queue.
    if (enabled && cur.origin === 'registry' && (!configurableMethods().includes(cur.connector) || cur.collection !== 'automatic')) throw new SourceError('no_collector', 400, `No generic connector collects "${cur.connector}" sources by configuration; choose another method or register it by hand.`);
    if (cur.origin === 'code') throw new SourceError('read_only_fields', 400, 'Defined in code.');
    if (cur.legacy_table && !cur.legacy_missing_at) await writeThrough(db, cur.legacy_table, cur.legacy_id, { enabled, actor: actor.name, disabled_reason: reason ?? undefined });
    await db.query(`UPDATE src_sources SET enabled = $2, updated_at = now() WHERE id = $1`, [id, enabled]);
    await changeRow(db, id, actor.name, enabled ? 'enabled' : 'disabled', { enabled: [cur.enabled, enabled] }, reason);
    return { changed: true };
  });
}

/** Adds a source. Where a collector can read it, its connector-table row is created too:
 *    News / Law & Standards with rss, html_listing, sitemap or pdf_index → news_sources (crawled by News and the Hub);
 *    Incident Map with rss or html_listing → im_feeds (read by the monthly intake);
 *    anything else (Register, planned observatories, manual, paid) → registered only, not collected. */
export async function createSource(outer: Db, d: SourceCreate, actor: { name: string; role: string }, areas: Record<string, readonly string[]>) {
  if (!canEdit(actor.role, d.datasets, areas)) throw new SourceError('not_allowed', 403);
  const access = d.access ?? 'public';
  const incident = d.datasets.includes('incident-map');
  if (incident && d.datasets.length > 1) throw new SourceError('one_collector_per_source', 400, 'Register an Incident Map feed separately from News and Hub sources.');
  const newsTarget = !incident && d.datasets.every((x) => x === 'news' || x === 'law-and-standards') && ['rss', 'html_listing', 'sitemap', 'pdf_index'].includes(d.connector) && collectable(access);
  const imTarget = incident && ['rss', 'html_listing'].includes(d.connector) && collectable(access);
  if (imTarget && !d.feed_url) throw new SourceError('feed_url_required');
  if (newsTarget && !d.website) throw new SourceError('website_required');
  const enabled = (newsTarget || imTarget) && collectable(access) ? d.enabled ?? true : false;
  const tier = d.authority_tier ?? (OFFICIAL_CATEGORIES.includes(d.category) ? 1 : d.category === 'igo' || d.category === 'standards_body' ? 2 : ['wire', 'media', 'research', 'civil_society'].includes(d.category) ? 3 : 4);
  return outer.transaction(async (db) => {
    const base = `${(d.country ?? 'int').toLowerCase()}-${slug(d.name)}` || 'source';
    let id = base;
    const taken = async (x: string) => (await db.query(`SELECT 1 FROM src_sources WHERE id = $1 UNION ALL SELECT 1 FROM news_sources WHERE id = $1 UNION ALL SELECT 1 FROM im_feeds WHERE id = $1 UNION ALL SELECT 1 FROM algo_sources WHERE id = $1`, [x])).rows.length > 0;
    for (let i = 2; await taken(id); i++) id = `${base}-${i}`;
    let origin = 'registry', legacy: string | null = null;
    if (newsTarget) {
      const legal = d.datasets.includes('law-and-standards'), news = d.datasets.includes('news');
      const method = d.connector === 'rss' ? 'feed' : d.connector;
      await db.query(`INSERT INTO news_sources (id, name, homepage, kind, feed_url, active, purpose, hub, to_newsroom, crawl_method, start_urls, country, jurisdiction, institution, category, grade, tier,
          language, languages, frequency_hours, priority, managed_in_admin, added_by, notes)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12,$13,$14,$15,$16,$17,$18,coalesce($19,24),coalesce($20,5),true,$21,NULL)`,
        [id, d.name, d.website, d.connector === 'rss' ? 'rss' : 'page', d.feed_url ?? null, enabled, legal && news ? 'both' : legal ? 'hub' : 'news', legal, news, method,
          d.connector === 'rss' || !d.website ? [] : [d.website], d.country ?? null, d.institution ?? null, NEWS_CATEGORY[d.category] ?? d.category, GRADE_OF_TIER[tier as 1 | 2 | 3 | 4],
          tier === 1 ? 1 : tier === 4 ? 3 : 2, d.languages?.[0] ?? 'en', d.languages ?? [], d.frequency_hours ?? null, d.priority ?? null, actor.name]);
      if (d.country) await db.query(`INSERT INTO intel_source_countries (source_id, country) SELECT $1, code FROM countries WHERE code = $2 ON CONFLICT DO NOTHING`, [id, d.country]);
      origin = 'news_sources'; legacy = id;
    } else if (imTarget) {
      if ((await db.query(`SELECT 1 FROM im_feeds WHERE url = $1`, [d.feed_url])).rows.length) throw new SourceError('already_there', 409);
      await db.query(`INSERT INTO im_feeds (id, name, publisher, url, kind, country, language, enabled, position, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,(SELECT coalesce(max(position), 0) + 1 FROM im_feeds),$9)`,
        [id, d.name, d.institution ?? null, d.feed_url, d.connector === 'rss' ? 'rss' : 'html', d.country && /^[A-Z]{2}$/.test(d.country) ? d.country : null, d.languages?.[0] ?? null, enabled, actor.name]);
      origin = 'im_feeds'; legacy = id;
    }
    await db.query(`INSERT INTO src_sources (id, name, country, jurisdiction, institution, category, official, authority_tier, authority_basis, website, api_url, feed_url, data_url, languages, datasets,
        connector, collection, access, access_note, licence, terms_note, robots_policy, rate_limit_per_min, auth_secret_name, frequency_hours, priority, enabled, trusted, owner, notes,
        origin, legacy_table, legacy_id, managed_in_registry, added_by, synced_at, licence_basis, licence_checked_on)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,true,$34,$35,$36,$37::date)`,
      [id, d.name, d.country ?? null, d.jurisdiction ?? d.country ?? null, d.institution ?? null, d.category, d.official ?? OFFICIAL_CATEGORIES.includes(d.category), tier,
        d.authority_tier ? 'manual' : `category:${d.category}`, d.website ?? null, d.api_url ?? null, d.feed_url ?? null, d.data_url ?? null, d.languages ?? [], d.datasets,
        d.connector, newsTarget || imTarget || (collectable(access) && configurableMethods().includes(d.connector)) ? 'automatic' : d.connector === 'manual' ? 'manual' : 'none', access,
        d.access_note ?? (access === 'not_collected_paid' ? 'not collected: paid access' : null), d.licence ?? null, d.terms_note ?? null, d.robots_policy ?? null,
        d.rate_limit_per_min ?? null, d.auth_secret_name ?? null, d.frequency_hours ?? null, d.priority ?? 5, enabled, d.trusted ?? true, d.owner ?? null, d.notes ?? null,
        origin, origin === 'registry' ? null : origin, legacy, actor.name, legacy ? new Date().toISOString() : null,
        d.licence ? 'person' : null, d.licence ? new Date().toISOString().slice(0, 10) : null]);
    if (legacy) await db.query(`UPDATE ${origin} SET registry_id = $1 WHERE id = $1`, [id]);
    if (d.connector_config || d.raw_storage) await db.query(`UPDATE src_sources SET connector_config = coalesce($2::jsonb, connector_config), raw_storage = coalesce($3, raw_storage) WHERE id = $1`,
      [id, d.connector_config ? JSON.stringify(d.connector_config) : null, d.raw_storage ?? null]);
    const generic = origin === 'registry' && collectable(access) && configurableMethods().includes(d.connector);
    await changeRow(db, id, actor.name, 'created', {}, d.reason ?? (origin === 'registry' ? (generic ? 'registered; collected by its generic connector once switched on' : 'registered; no collector reads it yet') : `created with its ${origin} row`));
    return { id, origin, enabled };
  });
}


/** Records a connectivity test (admin "Test"). */
export async function recordAttempt(db: Db, a: { source_id: string; kind: 'test' | 'collection'; ok: boolean; url: string | null; http_status?: number | null; error_class?: string | null;
  message?: string | null; content_type?: string | null; bytes?: number | null; ms?: number | null; actor: string }) {
  await db.query(`INSERT INTO src_attempts (source_id, kind, finished_at, ok, url, http_status, error_class, message, content_type, bytes, ms, actor) VALUES ($1,$2,now(),$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [a.source_id, a.kind, a.ok, a.url, a.http_status ?? null, a.error_class ?? null, a.message?.slice(0, 500) ?? null, a.content_type?.slice(0, 120) ?? null, a.bytes ?? null, a.ms ?? null, a.actor]);
}
