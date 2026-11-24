// The sync step of the central source registry (M1.5): keeps src_sources in step with the connector tables that
// remain authoritative for their collectors until Phase 4 (news_sources, algo_sources, im_feeds), plus the sources
// defined in code (code-sources.ts). Idempotent: a second run changes nothing and creates nothing.
//
//   * one registry row per legacy row (generated GDELT searches: one row per family, the members point at it);
//   * legacy-owned fields are mirrored on every run; registry-only fields are derived once and never overwritten
//     once a person has set them (managed_in_registry);
//   * a legacy row that disappeared is kept, disabled and marked legacy_missing_at (never deleted);
//   * the owner's data-access rule is enforced: a source whose access is not collectable is switched off in its
//     connector table too;
//   * legacy rows get registry_id; the counts are reconciled and the run fails loudly on a mismatch.
//
// Reads legacy tables in SQL only (scripts/check-boundaries.mjs R4). The worker job "sources-sync" (and the CLI
// `npm run sources:sync`) first lets the existing seeders load the JSON seed files into news_sources, then calls this.
import type { Db } from '../../db.js';
import { NOT_INGESTED_CLASSES, REGISTER_SOURCE_BASIS } from './register-source-classes.js';
import { originOf } from '../../core/url.js';
import { CODE_SOURCES, FAMILIES, type CodeSource } from './code-sources.js';
import { CHECKED_LICENCES, CHECKED_BASIS } from './checked-licences.js';
import { sameValue as same, categoryOfNews, tierOfNewsSource, ofRegisterKind, categoryOfIncidentFeed, accessOfNotIngested, collectable, OFFICIAL_CATEGORIES,
  type Category, type Connector } from './vocab.js';

/** The fields a sync writes. `derived` fields are only (re)computed while managed_in_registry is false. */
interface Mirror {
  legacy_table: string; legacy_id: string; origin: string;
  name: string; country: string | null; jurisdiction: string | null; institution: string | null;
  website: string | null; api_url: string | null; feed_url: string | null; data_url: string | null;
  languages: string[]; datasets: string[]; connector: Connector; connector_config: Record<string, unknown>; collection: 'automatic' | 'manual' | 'none';
  enabled: boolean; frequency_hours: number | null; update_frequency_stated: string | null; priority: number; licence?: string | null;
  /** Code sources only: when the licence was checked (see code-sources.ts LICENCE_CHECKED_ON). */
  licence_checked_on?: string | null;
  last_attempt_at: unknown; last_success_at: unknown; last_status: string | null; last_error: string | null;
  attempts_total: number; failures_total: number; native_labels: Record<string, unknown>;
  derived: { category: Category; official: boolean; authority_tier: number; authority_basis: string; access: string; access_note: string | null; trusted: boolean; terms_note?: string | null };
  added_by: string;
}

const COUNTRY = /^([A-Z]{2}|EU|INT)$/;
const countryOf = (v: unknown) => (typeof v === 'string' && COUNTRY.test(v.toUpperCase()) ? (v.toUpperCase() === 'UK' ? 'GB' : v.toUpperCase()) : null);
const num = (v: unknown) => (v == null ? 0 : Number(v));

// ------------------------------------------------------------------ legacy rows → mirrors

function newsConnector(kind: string, method: string, hub: boolean): Connector {
  if (kind === 'gdelt') return 'search_api';
  if (kind === 'federal_register') return 'api_json';
  if (hub) {
    const m: Record<string, Connector> = { feed: 'rss', api: 'api_json', search: 'search_api', sitemap: 'sitemap', html_listing: 'html_listing', pdf_index: 'pdf_index', browser: 'browser' };
    if (kind !== 'page' && m[method]) return m[method]!;
  }
  return kind === 'page' ? 'html_listing' : 'rss';
}

function fromNews(r: any): Mirror {
  const datasets = [...(r.to_newsroom || r.purpose === 'news' || r.purpose === 'both' ? ['news'] : []), ...(r.hub ? ['law-and-standards'] : [])];
  const cat = categoryOfNews(r.category);
  const { tier, basis } = tierOfNewsSource(r);
  const discovered = typeof r.added_by === 'string' && r.added_by.startsWith('discovery:');
  const attempts = num(r.hub_crawls) + num(r.news_crawls), failures = num(r.hub_failures) + num(r.news_failures);
  const languages = (r.languages?.length ? r.languages : r.language ? [r.language] : []) as string[];
  return {
    legacy_table: 'news_sources', legacy_id: r.id, origin: 'news_sources',
    name: r.name, country: countryOf(r.country), jurisdiction: r.jurisdiction ?? null, institution: r.institution ?? null,
    website: r.homepage ?? null, api_url: null, feed_url: r.feed_url ?? null, data_url: null, languages, datasets: datasets.length ? datasets : ['news'],
    connector: newsConnector(r.kind ?? 'rss', r.crawl_method ?? 'feed', !!r.hub),
    connector_config: { table: 'news_sources', kind: r.kind, crawl_method: r.crawl_method, query: r.query ?? null, start_urls: r.start_urls ?? [], newsroom_url: r.newsroom_url ?? null,
      purpose: r.purpose, hub: !!r.hub, to_newsroom: !!r.to_newsroom, discover: !!r.discover, discovery_role: r.discovery_role ?? null, wikidata_id: r.wikidata_id ?? null,
      robots_status: r.robots_status ?? null, managed_in_admin: !!r.managed_in_admin, deleted: !!r.deleted_at },
    collection: 'automatic', enabled: !!r.active && !r.deleted_at,
    frequency_hours: r.hub ? num(r.frequency_hours) || null : Math.max(1, Math.round(num(r.news_every_minutes) / 60)) || null, update_frequency_stated: null,
    priority: Math.min(9, Math.max(1, num(r.priority) || 5)),
    last_attempt_at: r.last_fetched_at, last_success_at: r.last_success_at, last_status: r.last_status ?? null, last_error: r.last_error ?? null,
    attempts_total: attempts, failures_total: failures,
    native_labels: { 'news.tier': r.tier ?? null, 'hub.grade': r.grade ?? null, 'news.category': r.category ?? null },
    derived: { category: cat, official: OFFICIAL_CATEGORIES.includes(cat), authority_tier: tier, authority_basis: basis, access: 'public', access_note: null, trusted: !discovered },
    added_by: r.added_by ?? 'seed',
  };
}

function registerConnector(r: any): Connector {
  const f = `${r.format ?? ''} ${r.collector ?? ''}`.toLowerCase();
  if (r.refresh_mode !== 'automatic') return 'manual';
  if (/socrata/.test(f)) return 'socrata';
  if (/ckan/.test(f)) return 'ckan';
  if (/gov\.?uk|atrs/.test(f)) return 'gov_uk_search';
  if (/xlsx|excel/.test(f)) return 'xlsx';
  if (/json|api/.test(f)) return 'api_json';
  if (/csv/.test(f)) return 'csv';
  return 'api_json';
}

function fromRegister(r: any): Mirror {
  // A listed-but-not-ingested source has the default kind: its publisher's class comes from the audited list (register-source-classes.ts).
  const audited = !r.ingested ? NOT_INGESTED_CLASSES[r.id] : undefined;
  const k = audited ? { category: audited.category, official: audited.official, tier: audited.tier } : ofRegisterKind(r.kind);
  const ok = r.last_refresh_status === 'ok' || r.last_refresh_status === 'baseline';
  return {
    legacy_table: 'algo_sources', legacy_id: r.id, origin: 'algo_sources',
    name: r.name, country: countryOf(r.jurisdiction), jurisdiction: r.jurisdiction ?? null, institution: r.owner ?? null,
    website: r.url ?? null, api_url: null, feed_url: null, data_url: r.data_url ?? null, languages: [], datasets: ['algorithm-register'],
    connector: registerConnector(r),
    connector_config: { table: 'algo_sources', format: r.format ?? null, collector: r.collector ?? null, refresh_mode: r.refresh_mode, refresh_enabled: r.refresh_enabled !== false,
      ingested: !!r.ingested, machine_readable: r.machine_readable ?? null, automation_feasibility: r.automation_feasibility ?? null,
      entries_in_source: r.entries_in_source ?? null, entries_ingested: r.entries_ingested ?? 0, level: r.level ?? null, schedule: 'register-monthly' },
    collection: !r.ingested ? 'none' : r.refresh_mode === 'automatic' ? 'automatic' : 'manual',
    enabled: !!r.ingested && r.refresh_mode === 'automatic' && r.refresh_enabled !== false,
    frequency_hours: r.refresh_mode === 'automatic' ? 24 * 30 : null, update_frequency_stated: r.update_frequency_stated ?? null, priority: 5,
    licence: r.licence ?? null,
    last_attempt_at: r.last_refreshed, last_success_at: ok ? r.last_refreshed ?? r.retrieved_at : r.retrieved_at, last_status: r.last_refresh_status ?? null, last_error: r.last_refresh_error ?? null,
    attempts_total: 0, failures_total: 0,
    native_labels: { 'register.kind': r.kind, 'register.level': r.level ?? null },
    derived: { category: k.category, official: k.official, authority_tier: k.tier, authority_basis: audited ? REGISTER_SOURCE_BASIS : `register.kind:${r.kind}`,
      access: r.ingested ? 'public' : accessOfNotIngested(r.not_ingested_reason), access_note: r.ingested ? null : r.not_ingested_reason ?? null, trusted: audited?.trusted ?? true },
    added_by: 'register snapshot',
  };
}

function fromIncidentFeed(r: any): Mirror {
  const cat = categoryOfIncidentFeed(r);
  return {
    legacy_table: 'im_feeds', legacy_id: r.id, origin: 'im_feeds',
    name: r.name, country: countryOf(r.country), jurisdiction: r.country ?? null, institution: r.publisher ?? null,
    website: originOf(r.url), api_url: null, feed_url: r.url, data_url: null, languages: r.language ? [r.language] : [], datasets: ['incident-map'],
    connector: r.kind === 'html' ? 'html_listing' : 'rss',
    connector_config: { table: 'im_feeds', kind: r.kind, disabled_reason: r.disabled_reason ?? null, position: r.position, schedule: 'incidents-monthly' },
    collection: 'automatic', enabled: !!r.enabled, frequency_hours: 24 * 30, update_frequency_stated: null, priority: 5,
    last_attempt_at: r.last_fetched_at, last_success_at: r.last_status === 'ok' ? r.last_fetched_at : null, last_status: r.last_status ?? null, last_error: r.last_error ?? null,
    attempts_total: 0, failures_total: 0,
    native_labels: {},
    derived: { category: cat, official: OFFICIAL_CATEGORIES.includes(cat), authority_tier: cat === 'civil_society' ? 3 : 1, authority_basis: `incident.feed:${cat}`,
      access: 'public', access_note: null, trusted: true },
    added_by: r.created_by ?? 'system',
  };
}

function fromCode(s: CodeSource, members: number): Mirror {
  return {
    legacy_table: 'code', legacy_id: s.id, origin: 'code',
    name: s.name, country: s.country ?? null, jurisdiction: s.country ?? null, institution: null,
    website: s.website, api_url: s.api_url ?? null, feed_url: s.feed_url ?? null, data_url: s.data_url ?? null, languages: s.languages ?? [], datasets: s.datasets,
    connector: s.connector, connector_config: { ...(s.config ?? {}), defined_in: s.ref, ...(s.family ? { family: { ...s.family, members } } : {}) },
    collection: s.collection, enabled: s.enabled, frequency_hours: s.frequency_hours ?? null, update_frequency_stated: null, priority: 5,
    last_attempt_at: null, last_success_at: null, last_status: null, last_error: null, attempts_total: 0, failures_total: 0, native_labels: {},
    derived: { category: s.category, official: s.official, authority_tier: s.tier, authority_basis: s.basis, access: s.access, access_note: s.access_note ?? null, trusted: true, terms_note: s.terms_note ?? null },
    added_by: 'code',
    ...(s.licence !== undefined ? { licence: s.licence, licence_checked_on: s.licence_checked_on ?? null } : {}),
  };
}

// ------------------------------------------------------------------ upsert

/** Fields compared for the history (health counters change on every crawl and are not history). */
const HISTORY_FIELDS = ['name', 'country', 'jurisdiction', 'institution', 'website', 'api_url', 'feed_url', 'data_url', 'languages', 'datasets', 'connector', 'collection', 'enabled',
  'frequency_hours', 'priority', 'licence', 'category', 'official', 'authority_tier', 'access', 'access_note', 'native_labels'] as const;
const CODE_BASIS = 'code: code-sources.ts';

async function freeId(db: Db, wanted: string, prefix: string): Promise<string> {
  const taken = async (id: string) => (await db.query('SELECT 1 FROM src_sources WHERE id = $1', [id])).rows.length > 0;
  if (!(await taken(wanted))) return wanted;
  let id = `${prefix}-${wanted}`;
  for (let i = 2; await taken(id); i++) id = `${prefix}-${wanted}-${i}`;
  return id;
}

export interface SyncStats { created: number; updated: number; unchanged: number; missing: number; switched_off_by_access: number }

/**
 * Records the licences of checked-licences.ts in the registry: only where the registry has no licence yet or still holds
 * the value this list wrote before (licence_basis = CHECKED_BASIS); never over a person's value or a value from elsewhere.
 * A history line per change. Returns the number of rows changed. Idempotent.
 */
export async function applyCheckedLicences(db: Db): Promise<number> {
  let n = 0;
  for (const c of CHECKED_LICENCES) {
    const cur = (await db.query<any>(`SELECT id, licence, licence_basis, licence_checked_on::text AS lco FROM src_sources WHERE id = $1`, [c.id])).rows[0];
    if (!cur) continue;
    const ours = cur.licence_basis === CHECKED_BASIS;
    if (!ours && (cur.licence != null || cur.licence_basis === 'person')) continue;   // a person's or another origin's licence wins
    const changes: Record<string, [unknown, unknown]> = {};
    if ((cur.licence ?? null) !== c.licence) changes.licence = [cur.licence ?? null, c.licence];
    if ((cur.lco ?? null) !== c.checked_on) changes.licence_checked_on = [cur.lco ?? null, c.checked_on];
    if (cur.licence_basis !== CHECKED_BASIS) changes.licence_basis = [cur.licence_basis ?? null, CHECKED_BASIS];
    if (!Object.keys(changes).length) continue;
    await db.query(`UPDATE src_sources SET licence = $2, licence_checked_on = $3::date, licence_basis = $4, updated_at = now() WHERE id = $1`, [c.id, c.licence, c.checked_on, CHECKED_BASIS]);
    await db.query(`INSERT INTO src_changes (source_id, actor, action, changes, note) VALUES ($1,'sync','licence_checked',$2::jsonb,$3)`,
      [c.id, JSON.stringify(changes), `licence checked on ${c.checked_on}: ${c.licence ?? 'no licence stated'} (${c.ref})`]);
    n++;
  }
  return n;
}

async function upsert(db: Db, m: Mirror, stats: SyncStats, prefix: string): Promise<string> {
  const cur = (await db.query<any>(m.legacy_table === 'code' ? `SELECT *, licence_checked_on::text AS lco FROM src_sources WHERE id = $1 AND legacy_table = 'code'` : `SELECT *, licence_checked_on::text AS lco FROM src_sources WHERE legacy_table = $1 AND legacy_id = $2`,
    m.legacy_table === 'code' ? [m.legacy_id] : [m.legacy_table, m.legacy_id])).rows[0];
  const managed = !!cur?.managed_in_registry;
  const d = m.derived;
  // Registry-only fields: derived while nobody has set them; a person's values win afterwards.
  const access = managed ? cur.access : d.access;
  const enabled = m.enabled && collectable(access);
  // Observatories (M3.0) subscribe to registered sources in obs_dataset_sources: their dataset ids are added here, so
  // a source keeps listing every dataset it feeds although its collector's table knows only its own.
  // The licence: a code source's licence (and its check date) comes from the code, unless a person set it in the registry
  // (licence_basis 'person'), which the sync never overwrites; other origins keep the registry's value (Register: its snapshot).
  const personLicence = cur?.licence_basis === 'person';
  const fromCodeLicence = m.licence !== undefined && !personLicence && m.legacy_table === 'code';
  const licence = personLicence ? cur.licence : m.licence !== undefined ? m.licence : cur?.licence ?? null;
  const subscribed: string[] = cur ? (await db.query<{ d: string[] }>(`SELECT coalesce(array_agg(dataset ORDER BY dataset), '{}') AS d FROM obs_dataset_sources WHERE source_id = $1`, [cur.id])).rows[0]!.d : [];
  const next: Record<string, unknown> = {
    name: m.name, country: m.country, jurisdiction: m.jurisdiction, institution: m.institution,
    website: m.website, api_url: m.api_url, feed_url: m.feed_url, data_url: m.data_url, languages: m.languages, datasets: [...new Set([...m.datasets, ...subscribed])],
    connector: m.connector, connector_config: m.connector_config, collection: m.collection, enabled,
    frequency_hours: m.frequency_hours, update_frequency_stated: m.update_frequency_stated, priority: m.priority,
    licence,
    ...(fromCodeLicence ? { licence_checked_on: m.licence_checked_on ?? null, licence_basis: CODE_BASIS } : {}),
    category: managed ? cur.category : d.category, official: managed ? cur.official : d.official,
    authority_tier: managed ? cur.authority_tier : d.authority_tier, authority_basis: managed ? cur.authority_basis : d.authority_basis,
    access, access_note: managed ? cur.access_note : d.access_note, native_labels: m.native_labels,
    last_attempt_at: m.last_attempt_at ?? null, last_success_at: m.last_success_at ?? null, last_status: m.last_status, last_error: m.last_error,
    attempts_total: m.attempts_total, failures_total: m.failures_total,
    reliability: m.attempts_total ? Math.max(0, Math.min(1, 1 - m.failures_total / m.attempts_total)) : null,
  };
  if (!cur) {
    const id = m.legacy_table === 'code' ? m.legacy_id : await freeId(db, m.legacy_id, prefix);
    await db.query(`INSERT INTO src_sources (id, name, country, jurisdiction, institution, category, official, authority_tier, authority_basis, native_labels, website, api_url, feed_url, data_url,
        languages, datasets, connector, connector_config, collection, access, access_note, licence, terms_note, frequency_hours, update_frequency_stated, priority, enabled, trusted,
        last_attempt_at, last_success_at, last_status, last_error, attempts_total, failures_total, reliability, origin, legacy_table, legacy_id, added_by, licence_checked_on, licence_basis, synced_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13,$14,$15,$16,$17,$18::jsonb,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36,$37,$38,$39,$40::date,$41, now())`,
      [id, next.name, next.country, next.jurisdiction, next.institution, next.category, next.official, next.authority_tier, next.authority_basis, JSON.stringify(next.native_labels),
        next.website, next.api_url, next.feed_url, next.data_url, next.languages, next.datasets, next.connector, JSON.stringify(next.connector_config), next.collection,
        next.access, next.access_note, next.licence, d.terms_note ?? null, next.frequency_hours, next.update_frequency_stated, next.priority, next.enabled, d.trusted,
        next.last_attempt_at, next.last_success_at, next.last_status, next.last_error, next.attempts_total, next.failures_total, next.reliability,
        m.origin, m.legacy_table, m.legacy_id, m.added_by, next.licence_checked_on ?? null, next.licence_basis ?? null]);
    await db.query(`INSERT INTO src_changes (source_id, actor, action, note) VALUES ($1,'sync','created',$2)`, [id, `registered from ${m.legacy_table === 'code' ? 'code' : m.legacy_table} ${m.legacy_id}`]);
    stats.created++;
    return id;
  }
  const changes: Record<string, [unknown, unknown]> = {};
  for (const f of HISTORY_FIELDS) if (!same(cur[f], next[f])) changes[f] = [cur[f] ?? null, next[f] ?? null];
  if ('licence_checked_on' in next && (cur.lco ?? null) !== next.licence_checked_on) changes.licence_checked_on = [cur.lco ?? null, next.licence_checked_on ?? null];
  if ('licence_basis' in next && (cur.licence_basis ?? null) !== next.licence_basis) changes.licence_basis = [cur.licence_basis ?? null, next.licence_basis ?? null];
  const reappeared = !!cur.legacy_missing_at;
  const sets = Object.keys(next);
  await db.query(`UPDATE src_sources SET ${sets.map((k, i) => `${k} = $${i + 2}${k === 'native_labels' || k === 'connector_config' ? '::jsonb' : k === 'licence_checked_on' ? '::date' : ''}`).join(', ')},
      legacy_missing_at = NULL, synced_at = now()${Object.keys(changes).length ? ', updated_at = now()' : ''} WHERE id = $1`,
    [cur.id, ...sets.map((k) => (k === 'native_labels' || k === 'connector_config' ? JSON.stringify(next[k]) : next[k]))]);
  if (Object.keys(changes).length || reappeared) {
    await db.query(`INSERT INTO src_changes (source_id, actor, action, changes, note) VALUES ($1,'sync','synced',$2::jsonb,$3)`,
      [cur.id, JSON.stringify(changes), reappeared ? `the ${m.legacy_table} row is back` : `changed in ${m.legacy_table === 'code' ? 'code' : m.legacy_table}`]);
    stats.updated++;
  } else stats.unchanged++;
  return cur.id;
}

// ------------------------------------------------------------------ the run

export interface Reconciliation { table: string; legacy_rows: number; linked_rows: number; registry_rows: number; ok: boolean }
export interface SyncResult { stats: SyncStats; reconciliation: Reconciliation[]; family_members: Record<string, number>; total: number; /** rows whose licence check (checked-licences.ts) was recorded in this run */ licences_recorded: number }

/** Thrown when the counts do not reconcile; the transaction is rolled back. */
export class ReconciliationError extends Error {
  constructor(public readonly reconciliation: Reconciliation[]) { super(`source registry reconciliation failed: ${reconciliation.filter((r) => !r.ok).map((r) => r.table).join(', ')}`); }
}

export async function syncRegistry(outer: Db): Promise<SyncResult> {
  return outer.transaction(async (db) => {
    const stats: SyncStats = { created: 0, updated: 0, unchanged: 0, missing: 0, switched_off_by_access: 0 };
    const family_members: Record<string, number> = {};
    const familyOf = (id: string) => FAMILIES.find((f) => new RegExp(`^${f.family!.pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*')}$`).test(id));

    // 1. Sources defined in code (generated families counted from their members).
    for (const s of CODE_SOURCES) {
      const n = s.family ? (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM news_sources WHERE id LIKE $1`, [s.family.pattern])).rows[0]!.n : 0;
      family_members[s.id] = n;
      await upsert(db, fromCode(s, n), stats, 'code');
    }
    // 2. Connector tables.
    const news = (await db.query<any>(`SELECT * FROM news_sources ORDER BY id`)).rows;
    const seen: Record<string, Set<string>> = { news_sources: new Set(), algo_sources: new Set(), im_feeds: new Set() };
    for (const r of news) {
      seen.news_sources!.add(r.id);
      const fam = familyOf(r.id);
      const regId = fam ? fam.id : await upsert(db, fromNews(r), stats, 'news');
      if (r.registry_id !== regId) await db.query(`UPDATE news_sources SET registry_id = $2 WHERE id = $1`, [r.id, regId]);
    }
    for (const r of (await db.query<any>(`SELECT * FROM algo_sources ORDER BY position, id`)).rows) {
      seen.algo_sources!.add(r.id);
      const regId = await upsert(db, fromRegister(r), stats, 'register');
      if (r.registry_id !== regId) await db.query(`UPDATE algo_sources SET registry_id = $2 WHERE id = $1`, [r.id, regId]);
    }
    for (const r of (await db.query<any>(`SELECT * FROM im_feeds ORDER BY position, id`)).rows) {
      seen.im_feeds!.add(r.id);
      const regId = await upsert(db, fromIncidentFeed(r), stats, 'im');
      if (r.registry_id !== regId) await db.query(`UPDATE im_feeds SET registry_id = $2 WHERE id = $1`, [r.id, regId]);
    }
    // 2b. Licences checked by an engineer for sources registered from a connector table (checked-licences.ts).
    const licences_recorded = await applyCheckedLicences(db);
    // 3. Legacy rows that disappeared: keep the registry row, switch it off, say so once.
    for (const g of (await db.query<any>(`SELECT id, legacy_table, legacy_id FROM src_sources WHERE legacy_table IN ('news_sources','algo_sources','im_feeds') AND legacy_missing_at IS NULL`)).rows) {
      if (seen[g.legacy_table]!.has(g.legacy_id)) continue;
      await db.query(`UPDATE src_sources SET legacy_missing_at = now(), enabled = false, updated_at = now() WHERE id = $1`, [g.id]);
      await db.query(`INSERT INTO src_changes (source_id, actor, action, note) VALUES ($1,'sync','legacy_missing',$2)`, [g.id, `the ${g.legacy_table} row ${g.legacy_id} no longer exists; the registry entry is kept and switched off`]);
      stats.missing++;
    }
    // 4. The data-access rule reaches the collectors: a source that may not be collected is off in its connector table.
    const off = (await db.query<any>(`SELECT id, legacy_table, legacy_id, access FROM src_sources WHERE access NOT IN ('public','free_registration') AND legacy_missing_at IS NULL AND legacy_table IN ('news_sources','im_feeds','algo_sources')`)).rows;
    for (const s of off) {
      const r = s.legacy_table === 'news_sources' ? await db.query(`UPDATE news_sources SET active = false, managed_in_admin = true WHERE id = $1 AND active RETURNING id`, [s.legacy_id])
        : s.legacy_table === 'im_feeds' ? await db.query(`UPDATE im_feeds SET enabled = false, disabled_reason = $2 WHERE id = $1 AND enabled RETURNING id`, [s.legacy_id, `Source registry: ${s.access.replace(/_/g, ' ')}.`])
        : await db.query(`UPDATE algo_sources SET refresh_enabled = false, updated_at = now() WHERE id = $1 AND refresh_enabled AND refresh_mode = 'automatic' RETURNING id`, [s.legacy_id]);
      if (r.rows.length) {
        await db.query(`INSERT INTO src_changes (source_id, actor, action, note) VALUES ($1,'sync','disabled',$2)`, [s.id, `switched off in ${s.legacy_table}: access is ${s.access}`]);
        stats.switched_off_by_access++;
      }
    }
    // 5. Reconciliation: every legacy row has a registry row (directly or through its family).
    const reconciliation: Reconciliation[] = [];
    for (const t of ['news_sources', 'algo_sources', 'im_feeds']) {
      const r = (await db.query<any>(`SELECT count(*)::int AS legacy, count(*) FILTER (WHERE x.registry_id IS NOT NULL AND EXISTS (SELECT 1 FROM src_sources s WHERE s.id = x.registry_id))::int AS linked FROM ${t} x`)).rows[0];
      const reg = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM src_sources WHERE legacy_table = $1 AND legacy_missing_at IS NULL`, [t])).rows[0]!.n;
      const familyRows = t === 'news_sources' ? Object.entries(family_members).reduce((a, [, n]) => a + n, 0) : 0;
      reconciliation.push({ table: t, legacy_rows: r.legacy, linked_rows: r.linked, registry_rows: reg, ok: r.legacy === r.linked && reg === r.legacy - familyRows });
    }
    if (reconciliation.some((r) => !r.ok)) throw new ReconciliationError(reconciliation);
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM src_sources`)).rows[0]!.n;
    return { stats, reconciliation, family_members, total, licences_recorded };
  });
}

/**
 * The registry row of one row of a connector table, created from that row when the hourly sync has not seen it yet
 * (a source added minutes ago, or a test database). Used by the per-source queue jobs of the Register refresh and the
 * Incident Map check (M4.5/M4.6) to record their attempts against the registry. Null when the legacy row is missing.
 */
export async function ensureLegacySource(db: Db, table: 'algo_sources' | 'im_feeds', legacyId: string): Promise<string | null> {
  const cur = (await db.query<{ id: string }>(`SELECT id FROM src_sources WHERE legacy_table = $1 AND legacy_id = $2`, [table, legacyId])).rows[0];
  if (cur) return cur.id;
  const row = (await db.query<any>(`SELECT * FROM ${table === 'algo_sources' ? 'algo_sources' : 'im_feeds'} WHERE id = $1`, [legacyId])).rows[0];
  if (!row) return null;
  const stats: SyncStats = { created: 0, updated: 0, unchanged: 0, missing: 0, switched_off_by_access: 0 };
  const id = await upsert(db, table === 'algo_sources' ? fromRegister(row) : fromIncidentFeed(row), stats, table === 'algo_sources' ? 'register' : 'im');
  await db.query(`UPDATE ${table} SET registry_id = $2 WHERE id = $1 AND registry_id IS DISTINCT FROM $2`, [legacyId, id]);
  return id;
}
