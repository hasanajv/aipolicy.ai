// The connector registry and the runner (M4.3/M4.4).
//
//   registry   connectors register once (generic ones here; dataset ones from their own folder through
//              src/jobs/collect.ts). connectorFor(source): a dataset connector that claims the source wins; otherwise
//              the generic connector of the source's method (src_sources.connector).
//   guard      ONLY FREE PUBLIC SOURCES (owner's rule, 18 Nov 2026): a source whose access is not 'public' or
//              'free_registration' (not_collected_paid, _terms, _robots, _login, _technical, _scope), whose collection is
//              'none', or that is manual, is refused before any request. robots.txt and the SSRF rules are the shared
//              client's (core/http.ts) and cannot be switched off per source.
//   runner     collectSource(): one attempt in src_attempts; every document the connector retrieved is stored
//              (modules/documents/store.ts: content-addressed raw copy where the licence permits, otherwise metadata and
//              checksum; a new version only when the checksum changed); tabular sources refused when they return fewer
//              than half the rows of the last successful collection (the Register's guard, generalised); the source's
//              health updated for registry-managed sources (legacy-backed ones get theirs from their collector via the
//              sources sync). One failing source never stops another (each is its own queue job).
import type { Db } from '../../db.js';
import { createHttpClient, loadHostLimits, HttpError, type Fetcher } from '../../core/http.js';
import { classifyError } from '../jobs/queue.js';
import { NetworkTracker } from '../../net-health.js';
import { collectable, ACCESS } from '../sources/vocab.js';
import { storeDocument, conditionalFor, type StoreResult } from '../documents/store.js';
import { GENERIC_CONNECTORS, ConnectorConfigError } from './generic.js';
import { recordUnavailable } from '../changes/detect.js';
import type { CollectedItem, Connector, ConnectorSource } from './types.js';

const REGISTRY = new Map<string, Connector>();
export function registerConnector(c: Connector) {
  const prev = REGISTRY.get(c.id);
  if (prev && prev !== c) throw new Error(`connector "${c.id}" is registered twice`);
  REGISTRY.set(c.id, c);
}
for (const c of GENERIC_CONNECTORS) registerConnector(c);
export const connectors = () => [...REGISTRY.values()];
/** The connector for a source: a dataset connector that claims it, else the generic one for its method, else null. */
export function connectorFor(src: ConnectorSource): Connector | null {
  const all = connectors();
  return all.find((c) => c.appliesTo?.(src)) ?? all.find((c) => !c.appliesTo && c.methods.includes(src.connector)) ?? null;
}
/** The methods a generic connector can collect by configuration alone. */
export const configurableMethods = () => connectors().filter((c) => !c.appliesTo && c.family !== 'manual').flatMap((c) => c.methods);

export class NotCollectableError extends Error {
  readonly errorClass = 'validation' as const; readonly permanent = true;
  constructor(m: string) { super(m); this.name = 'NotCollectableError'; }
}
/** Why a source may not be collected automatically, or null when it may. */
export function refusal(src: Pick<ConnectorSource, 'access' | 'collection' | 'connector'>): string | null {
  if (!collectable(src.access)) return `not collected: ${ACCESS[src.access as keyof typeof ACCESS] ?? src.access} (only free public sources are collected)`;
  if (src.collection === 'none') return 'not collected: the source is marked "not collected" in the registry';
  if (src.collection === 'manual' || src.connector === 'manual') return 'collected by hand (manual submission): nothing is fetched automatically';
  return null;
}

const SRC_COLS = `id, name, connector, connector_config, access, collection, enabled, trusted, licence, terms_note, raw_storage, robots_policy, rate_limit_per_min,
  auth_secret_name, frequency_hours, website, feed_url, api_url, data_url, datasets, institution, country, languages, origin, legacy_table, legacy_id`;
export async function loadSource(db: Db, id: string): Promise<ConnectorSource | null> {
  return (await db.query<ConnectorSource>(`SELECT ${SRC_COLS} FROM src_sources WHERE id = $1`, [id])).rows[0] ?? null;
}

export interface CollectOptions { fetcher?: Fetcher; actor?: string; now?: Date; root?: string; jobId?: number | null; gapMs?: number; retryDelayMs?: number;
  /** Return every item (`all`), for a dataset step that turns items into candidates (M3.3); by default only a sample. */
  keepItems?: boolean;
  /** A key resolved by the caller (resolveSecret) for a source that needs one; handed to the connector, never stored. */
  secret?: string }
export interface CollectResult {
  source_id: string; connector: string; ok: boolean; attempt_id: number; error?: string; error_class?: string;
  items: number; rows_total: number | null; documents: number; new_documents: number; changed: number; unchanged: number; not_modified: number;
  metadata_only: number; raw_stored: number; notes: string[]; sample: CollectedItem[]; all?: CollectedItem[];
}

/** Collects one registered source now. Never throws for a source-level failure: the attempt records it (ok = false). */
export async function collectSource(db: Db, sourceId: string, o: CollectOptions = {}): Promise<CollectResult> {
  const src = await loadSource(db, sourceId);
  if (!src) throw new NotCollectableError(`no source ${sourceId} in the registry`);
  const why = refusal(src);
  if (why) throw new NotCollectableError(why);
  const con = connectorFor(src);
  if (!con) throw new NotCollectableError(`no connector for the collection method "${src.connector}"`);
  const started = Date.now();
  const actor = o.actor ?? 'connector';
  const attempt = (await db.query<{ id: number }>(`INSERT INTO src_attempts (source_id, kind, job_id, url, actor) VALUES ($1,'collection',$2,$3,$4) RETURNING id::int AS id`,
    [src.id, o.jobId ?? null, src.connector_config?.url ?? src.feed_url ?? src.api_url ?? src.data_url ?? src.website, actor])).rows[0]!.id;
  await loadHostLimits(db);
  // A source's own rate limit (requests per minute) widens the per-host gap; robots.txt Crawl-delay too.
  const baseGap = o.gapMs ?? Number(process.env.CRAWL_HOST_GAP_MS ?? 1500);
  const http = createHttpClient({ purpose: 'collector', fetcher: o.fetcher, gapMs: src.rate_limit_per_min ? Math.max(baseGap, Math.ceil(60_000 / src.rate_limit_per_min)) : baseGap,
    honourCrawlDelay: true, retries: 2, retryDelayMs: o.retryDelayMs ?? 3000, network: new NetworkTracker() });
  const res: CollectResult = { source_id: src.id, connector: con.id, ok: false, attempt_id: attempt, items: 0, rows_total: null, documents: 0, new_documents: 0, changed: 0, unchanged: 0,
    not_modified: 0, metadata_only: 0, raw_stored: 0, notes: [], sample: [] };
  let firstStatus: number | null = null, contentType: string | null = null, bytes = 0;
  try {
    if (con.configSchema) { const p = con.configSchema.safeParse(src.connector_config ?? {}); if (!p.success) throw new ConnectorConfigError(`connector_config: ${p.error.issues.map((i: { message: string }) => i.message).join('; ')}`); }
    const out = await con.collect(src, { db, http, now: o.now ?? new Date(), fetcher: o.fetcher, secret: o.secret, log: (m) => res.notes.push(m), conditional: (u) => conditionalFor(db, u, o.root) });
    res.items = out.items.length; res.rows_total = out.rows_total ?? null; res.notes.push(...out.notes); res.sample = out.items.slice(0, 10); if (o.keepItems) res.all = out.items;
    for (const d of out.documents) {
      const s: StoreResult = await storeDocument(db, { url: d.url, retrieval: d.retrieval, connector: src.connector, retrievedBy: `connector ${con.id}`, source: src, attemptId: attempt, title: d.title, tabular: d.tabular, root: o.root,
        ...(d.metadataOnly ? { policy: { policy: 'metadata_only' as const, basis: `metadata only: ${d.metadataOnly}`.slice(0, 300) } } : {}) });
      res.documents++; firstStatus ??= d.retrieval.status; contentType ??= d.retrieval.contentType; bytes += d.retrieval.body.length;
      if (s.created) res.new_documents++;
      if (s.notModified) res.not_modified++; else if (s.changed) { res.changed++; if (s.policy === 'raw_stored') res.raw_stored++; else res.metadata_only++; } else res.unchanged++;
    }
    // Bad data from a tabular source (fewer than half the rows of the last good collection): refused, nothing used.
    const total = out.rows_total ?? (con.family === 'dataset' || con.family === 'api' ? out.items.length : null);
    if (con.rowGuard !== false && total != null && res.not_modified === 0) {
      const prev = (await db.query<{ found: number }>(`SELECT found FROM src_attempts WHERE source_id = $1 AND kind = 'collection' AND ok AND found IS NOT NULL AND id <> $2 ORDER BY started_at DESC, id DESC LIMIT 1`, [src.id, attempt])).rows[0]?.found;
      if (prev != null && prev >= 10 && total < prev / 2) throw Object.assign(new Error(`refused: ${total} rows, fewer than half of the ${prev} of the last successful collection (the source may be broken; nothing was used)`), { errorClass: 'validation' });
    }
    res.ok = true;
  } catch (e) {
    res.error = (e as Error).message.slice(0, 500);
    res.error_class = (e as { errorClass?: string }).errorClass ?? classifyError(e);
    const status = e instanceof HttpError ? e.status : (e as { status?: number }).status;
    if (status) firstStatus ??= status;
    // A 404/410 is not proof that the records resting on the address are invalid (M4.8): their review tasks say
    // "source unavailable"; nothing else changes. Only for an address already known as a document.
    const url = src.connector_config?.url ?? src.feed_url ?? src.api_url ?? src.data_url ?? src.website;
    if ((status === 404 || status === 410) && url) {
      const doc = (await db.query<{ id: string }>(`SELECT id::text AS id FROM doc_documents WHERE url_key = aip_url_key($1)`, [url])).rows[0];
      if (doc) await recordUnavailable(db, { documentId: doc.id, status, detectedBy: `connector ${con.id}` }).catch(() => null);
    }
  }
  await db.query(`UPDATE src_attempts SET finished_at = now(), ok = $2, http_status = $3, error_class = $4, message = $5, content_type = $6, bytes = $7, ms = $8, found = $9, new_docs = $10, changed = $11 WHERE id = $1`,
    [attempt, res.ok, firstStatus, res.ok ? null : res.error_class, res.ok ? (res.notes.slice(0, 3).join('; ').slice(0, 500) || null) : res.error, contentType?.slice(0, 120) ?? null, bytes || null, Date.now() - started,
      res.ok ? res.rows_total ?? res.items : null, res.new_documents, res.changed]);
  if (src.origin === 'registry') {
    // Health of a registry-managed source (legacy-backed sources: their collector's table is mirrored by sources-sync).
    await db.query(`UPDATE src_sources SET last_attempt_at = now(), last_success_at = CASE WHEN $2 THEN now() ELSE last_success_at END, last_status = $3, last_error = $4,
        consecutive_failures = CASE WHEN $2 THEN 0 ELSE consecutive_failures + 1 END, attempts_total = attempts_total + 1, failures_total = failures_total + CASE WHEN $2 THEN 0 ELSE 1 END,
        reliability = (attempts_total + 1 - failures_total - CASE WHEN $2 THEN 0 ELSE 1 END)::real / (attempts_total + 1),
        next_run_at = now() + make_interval(hours => coalesce(frequency_hours, 24)), updated_at = now() WHERE id = $1`,
      [src.id, res.ok, res.ok ? 'ok' : res.error_class, res.ok ? null : res.error]);
  }
  return res;
}

/**
 * Manual submission (the "manual" connector): a person gives an address; it is read once through the shared client
 * (robots.txt, SSRF rules, size limit) and stored like any collected document. A source that is not a free public
 * source is refused here too.
 */
export async function submitDocument(db: Db, i: { url: string; sourceId?: string | null; actor: string; fetcher?: Fetcher; root?: string }) {
  const src = i.sourceId ? await loadSource(db, i.sourceId) : null;
  if (i.sourceId && !src) throw new NotCollectableError(`no source ${i.sourceId} in the registry`);
  if (src && !collectable(src.access)) throw new NotCollectableError(refusal(src)!);
  const http = createHttpClient({ purpose: 'collector', fetcher: i.fetcher });
  const r = await http.request(i.url, { accept: 'text/html,application/xhtml+xml,application/pdf,application/json,text/csv,application/xml;q=0.9,*/*;q=0.5' });
  if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status} from ${i.url}`), { status: r.status, errorClass: r.status >= 500 ? 'http_5xx' : 'http_4xx' });
  const s = await storeDocument(db, { url: i.url, retrieval: r, connector: 'manual', retrievedBy: `manual submission (${i.actor})`, source: src, root: i.root });
  if (s.created) await db.query(`UPDATE doc_documents SET collection_method = 'manual' WHERE id = $1 AND collection_method = 'connector'`, [s.documentId]);
  return { document_id: s.documentId, version_id: s.versionId, version_no: s.versionNo, changed: s.changed, storage: s.policy, storage_basis: s.basis, language: s.language, sha256: s.sha256, http_status: r.status };
}
