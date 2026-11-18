// The Register refresh's per-source queue job (M4.5; migration 070). refresh.ts keeps the run envelope (algo_runs, the
// worker job "register-monthly" with its lock and schedule) and every rule about the register's data; this file is the
// download step of ONE source as a job of the shared queue (modules/jobs):
//
//   one job per adapter (per source; the US federal inventory's two sources share one download), idempotency key
//   register:<period>:<sources>:<run>, so a run taken up again after a crash finds the jobs (and the downloads) of its
//   earlier attempt instead of adding new ones;
//   retries: a network failure or a server error (5xx) is tried once more at once (the run waits for its jobs); any
//   other failure goes straight to the dead letter; either way the source fails in the run and keeps last month's rows;
//   every attempt is a row in src_attempts (the source registry shows it, with the job), and every downloaded file is
//   stored through the document store (modules/documents/store.ts: a copy only where the source's licence permits,
//   otherwise metadata and checksum; a new version only when the checksum changes);
//   what the job downloaded is staged (algo_refresh_fetches / algo_refresh_files), never written to the register: the
//   run writes the register once it has seen every download (the network circuit breaker needs all of them).
//
// The job is worked by its run (runBy 'owner'), not by the shared "queue" worker job. Retrying a job from the dead
// letter after its run has finished queues a new refresh of that source (refresh.ts adoptRetried).
import { z } from 'zod';
import type { Db } from '../db.js';
import type { Fetcher } from '../core/http.js';
import type { HttpResult } from '../core/http.js';
import { defineJob } from '../modules/jobs/registry.js';
import { PermanentJobError, classifyError } from '../modules/jobs/queue.js';
import { ensureLegacySource } from '../modules/sources/sync.js';
import { startAttempt, finishAttempt } from '../modules/sources/attempts.js';
import { loadSource } from '../modules/connectors/registry.js';
import { storeDocument, type Retrieval } from '../modules/documents/store.js';
import { NetworkTracker } from '../net-health.js';
import { createContext } from './http.js';
import { ADAPTERS } from './adapters/index.js';
import type { Adapter, AdapterResult, RawFile } from './adapters/types.js';

export const REGISTER_SOURCE_TYPE = 'register_source';
const TRANSIENT = new Set(['network', 'http_5xx']);

/** What the run passes to its jobs: the refresh's own dependencies, and an in-memory copy of what each job downloaded. */
export interface RegisterJobDeps {
  fetcher?: Fetcher; now?: () => Date; gapMs?: number; storageDir?: string; adapters?: Record<string, Adapter>;
  cache?: Map<number, { out: AdapterResult; logs: string[] }>;
}

const synthetic = (f: RawFile, at: Date): Retrieval => {
  const headers = new Headers(f.contentType ? { 'content-type': f.contentType } : {});
  return { status: 200, finalUrl: f.url, headers, contentType: f.contentType ?? null, mime: (f.contentType ?? '').split(';')[0]!.trim().toLowerCase(), body: f.data, etag: null, lastModified: null, retrievedAt: at };
};

export const REGISTER_SOURCE = defineJob<z.ZodObject<{ fetch_id: z.ZodNumber; run_key: z.ZodString; sources: z.ZodArray<z.ZodString> }>, RegisterJobDeps>({
  type: REGISTER_SOURCE_TYPE, label: 'Global Algorithm Register: download one source for the monthly refresh (staged; the run writes the register)',
  queue: 'register', dataset: 'algorithm-register', area: 'hub', class: 'A', runBy: 'owner', retryBackoffMinutes: 0,
  payload: z.object({ fetch_id: z.number().int().positive(), run_key: z.string().min(3).max(120), sources: z.array(z.string().min(1).max(200)).min(1).max(20) }),
  leaseMinutes: 60, maxAttempts: 2, priority: 4,
  concurrencyKey: (p) => `register:${p.sources[0]}`,
  run: async (ctx, p) => {
    const { db } = ctx;
    const deps = ctx.deps ?? {};
    const row = (await db.query<any>(`SELECT id::int AS id, adapter, source_ids, status FROM algo_refresh_fetches WHERE id = $1`, [p.fetch_id])).rows[0];
    if (!row) throw new PermanentJobError(`no staged download ${p.fetch_id}`, 'bug');
    if (row.status === 'fetched' || row.status === 'applied') return { already: row.status };   // a second claim of a finished download: nothing to do
    const adapter = (deps.adapters ?? ADAPTERS)[row.adapter];
    if (!adapter) throw new PermanentJobError(`no automatic download "${row.adapter}"`, 'bug');
    const now = (deps.now ?? (() => new Date()))();
    const started = Date.now();
    // One attempt per registered source this download feeds.
    const regIds: (string | null)[] = [];
    for (const id of row.source_ids as string[]) regIds.push(await ensureLegacySource(db, 'algo_sources', id).catch(() => null));
    const attempts: { reg: string; attempt: number; source: string }[] = [];
    for (const [i, reg] of regIds.entries()) if (reg) attempts.push({ reg, source: row.source_ids[i], attempt: await startAttempt(db, { source_id: reg, job_id: ctx.job.id, url: null, actor: 'register refresh' }) });
    const network = new NetworkTracker();
    const logs: string[] = [];
    const seen = new Map<string, HttpResult>();
    let out: AdapterResult;
    try {
      const inner = createContext({ fetcher: deps.fetcher, now, gapMs: deps.gapMs, network, log: (m) => logs.push(m) });
      out = await adapter.run({ ...inner, get: async (url, o) => { const g = await inner.get(url, o); if (g.result) { seen.set(g.url, g.result); seen.set(url, g.result); } return g; } });
    } catch (e) {
      const msg = (e as Error).message ?? String(e);
      const cls = classifyError(e);
      await db.query(`UPDATE algo_refresh_fetches SET status = 'failed', error = $2, error_class = $3, attempts = attempts + 1, network = $4::jsonb, job_id = $5 WHERE id = $1`,
        [row.id, msg.slice(0, 2000), cls, JSON.stringify(network.snapshot()), ctx.job.id]);
      for (const a of attempts) await finishAttempt(db, a.attempt, { ok: false, error_class: cls, message: msg, ms: Date.now() - started });
      await ctx.log('warn', `${adapter.name}: ${msg}`);
      // A server error or a network failure is tried once more; anything else (a refusal, robots.txt, a changed file) is not.
      if (TRANSIENT.has(cls) && !network.tripped()) throw Object.assign(new Error(msg), { errorClass: cls });
      throw new PermanentJobError(msg, cls);
    }
    // The files the adapter downloaded: kept for the run (staged) and recorded in the document store.
    const docs: { url: string; document_id: string; version_no: number | null; storage: string; changed: boolean }[] = [];
    const src = regIds[0] ? await loadSource(db, regIds[0]) : null;
    let bytes = 0, firstStatus: number | null = null, contentType: string | null = null, newDocs = 0, changed = 0;
    for (const f of out.raw) {
      bytes += f.data.length;
      if (!/^https?:\/\//i.test(f.url)) continue;
      const res = seen.get(f.url);
      firstStatus ??= res?.status ?? 200; contentType ??= res?.contentType ?? f.contentType ?? null;
      try {
        const s = await storeDocument(db, { url: f.url, retrieval: res ? { ...res, body: f.data } : synthetic(f, now), connector: src?.connector ?? 'register-adapter', retrievedBy: `register refresh (${adapter.name})`,
          source: src, attemptId: attempts[0]?.attempt ?? null, root: deps.storageDir });
        if (s.created) newDocs++;
        if (s.changed) changed++;
        docs.push({ url: f.url, document_id: s.documentId, version_no: s.versionNo, storage: s.policy, changed: s.changed });
      } catch (e) { logs.push(`document store: ${(e as Error).message.slice(0, 200)}`); }
    }
    await db.transaction(async (tx) => {
      await tx.query(`DELETE FROM algo_refresh_files WHERE fetch_id = $1`, [row.id]);
      for (const [i, f] of out.raw.entries()) await tx.query(`INSERT INTO algo_refresh_files (fetch_id, position, name, url, content_type, data) VALUES ($1,$2,$3,$4,$5,$6)`, [row.id, i, f.name, f.url, f.contentType ?? null, f.data]);
      await tx.query(`UPDATE algo_refresh_fetches SET status = 'fetched', error = NULL, error_class = NULL, attempts = attempts + 1, output = $2::jsonb, network = $3::jsonb, documents = $4::jsonb, job_id = $5, fetched_at = now() WHERE id = $1`,
        [row.id, JSON.stringify({ rows: out.rows, entriesInSource: out.entriesInSource ?? null, notes: out.notes ?? [], logs }), JSON.stringify(network.snapshot()), JSON.stringify(docs), ctx.job.id]);
    });
    deps.cache?.set(row.id, { out, logs });
    for (const a of attempts) await finishAttempt(db, a.attempt, { ok: true, http_status: firstStatus, content_type: contentType, bytes: bytes || null, ms: Date.now() - started,
      found: out.rows[a.source]?.length ?? null, new_docs: newDocs, changed });
    const rows = Object.fromEntries((row.source_ids as string[]).map((s) => [s, out.rows[s]?.length ?? null]));
    await ctx.log('info', `${adapter.name}: ${Object.entries(rows).map(([s, n]) => `${s} ${n ?? 'missing'} rows`).join(', ')}; ${out.raw.length} files (${docs.filter((d) => d.storage === 'raw_stored').length} copies kept, ${docs.filter((d) => d.storage === 'metadata_only').length} metadata only)`);
    return { sources: row.source_ids, rows, files: out.raw.length, documents: docs.length, new_documents: newDocs, changed_documents: changed };
  },
});

/** The staged download of a run, read back (from the run's memory when the job ran in this process). */
export async function stagedOutput(db: Db, fetchId: number, cache?: RegisterJobDeps['cache']): Promise<{ out: AdapterResult; logs: string[] } | null> {
  const hit = cache?.get(fetchId);
  if (hit) return hit;
  const r = (await db.query<{ output: any }>(`SELECT output FROM algo_refresh_fetches WHERE id = $1`, [fetchId])).rows[0];
  if (!r?.output) return null;
  const files = (await db.query<any>(`SELECT name, url, content_type, data FROM algo_refresh_files WHERE fetch_id = $1 ORDER BY position`, [fetchId])).rows;
  return { out: { rows: r.output.rows ?? {}, entriesInSource: r.output.entriesInSource ?? undefined, notes: r.output.notes ?? [], raw: files.map((f) => ({ name: f.name, url: f.url, contentType: f.content_type, data: Buffer.from(f.data) })) }, logs: r.output.logs ?? [] };
}
