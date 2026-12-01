// Collection for the Enforcement & Litigation Tracker (M3.3), on the shared connector interface and HTTP client (M4.3,
// modules/connectors): each linked source with `collect` on (obs_dataset_sources) is read by its connector — a generic
// one by configuration, or the dataset connector that claims it (the Incident Map intake feeds) — its documents are
// stored by the runner (M4.4), and every item that matches the tracker's keyword rules becomes a CANDIDATE in review:
// one candidate per address, never two (an address already cited by a record of the tracker is not added again).
// Nothing is published; no AI is used. One failing source never stops another (each source is its own queue job).
import { z } from 'zod';
import type { Db } from '../../../db.js';
import type { Fetcher } from '../../../core/http.js';
import { collectSource, NotCollectableError } from '../../connectors/registry.js';
import { defineJob } from '../../jobs/registry.js';
import { PermanentJobError } from '../../jobs/queue.js';
import { collectable } from '../../sources/vocab.js';
import { createRecord } from '../../observatory/store.js';
import { ENFORCEMENT } from './definition.js';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Whole-word, accent- and case-insensitive matching; short upper-case tokens (AI, KI, LLM) must match in capitals. */
export function keywordMatcher(keywords: string[]) {
  const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
  const rules = keywords.filter((k) => k.trim()).map((k) => {
    const caps = /^[A-Z.]{2,4}$/.test(k.trim());
    return { k, re: new RegExp(`(^|[^\\p{L}\\p{N}])${esc(fold(k.trim()))}(?=$|[^\\p{L}\\p{N}])`, caps ? 'u' : 'iu') };
  });
  return (text: string) => { const t = fold(text); return rules.filter((r) => r.re.test(t)).map((r) => r.k); };
}
const urlKey = (u: string) => { try { const x = new URL(u); x.hash = ''; return `${x.protocol}//${x.host.toLowerCase()}${x.pathname.replace(/\/+$/, '')}${x.search}`; } catch { return u; } };

export const COLLECTOR = (sourceId: string) => ({ name: `enforcement collection (${sourceId})`, kind: 'system' as const });

export async function collectForTracker(db: Db, sourceId: string, o: { fetcher?: Fetcher; jobId?: number | null } = {}) {
  const link = (await db.query<any>(`SELECT l.collect, l.keywords, s.name, s.country, s.category, s.institution, s.enabled, s.access FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id
    WHERE l.dataset = 'enforcement' AND l.source_id = $1`, [sourceId])).rows[0];
  if (!link) throw new NotCollectableError(`${sourceId} is not a source of the Enforcement & Litigation Tracker`);
  if (!link.collect) throw new NotCollectableError(`${sourceId} is read by a person for the tracker (collection is off)`);
  if (!collectable(link.access)) throw new NotCollectableError(`${sourceId}: only free public sources are collected`);
  const r = await collectSource(db, sourceId, { fetcher: o.fetcher, jobId: o.jobId ?? null, actor: 'enforcement collection', keepItems: true });
  const stats = { source_id: sourceId, ok: r.ok, error: r.error ?? null, error_class: r.error_class ?? null, items: r.items, matched: 0, created: 0, existing: 0, already_cited: 0, documents: r.documents };
  if (!r.ok) return stats;
  const match = keywordMatcher(link.keywords?.length ? link.keywords : ENFORCEMENT.keywords);
  for (const it of r.all ?? []) {
    if (!it.url || !it.title) continue;
    const kws = match(`${it.title} ${it.summary ?? ''}`);
    if (!kws.length) continue;
    stats.matched++;
    const cited = (await db.query(`SELECT 1 FROM obs_sources s JOIN obs_records o ON o.id = s.record_id WHERE o.dataset = 'enforcement' AND aip_url_key(s.url) = aip_url_key($1) LIMIT 1`, [it.url])).rows.length;
    const key = `collected:${urlKey(it.url)}`;
    if (cited && !(await db.query(`SELECT 1 FROM obs_records WHERE key = $1`, [key])).rows.length) { stats.already_cited++; continue; }
    const res = await createRecord(db, ENFORCEMENT, {
      key, origin: `collector:${sourceId}`, origin_ref: it.url,
      fields: {
        title: it.title.slice(0, 300), country: /^[A-Z]{2}$/.test(link.country ?? '') || ['EU', 'INT'].includes(link.country) ? link.country : null,
        authority_name: link.category === 'regulator' || link.category === 'court' ? link.institution ?? null : null,
        review_note: `Collected from ${link.name} (${it.published?.slice(0, 10) ?? 'date not given'}); matched: ${kws.join(', ')}. Decide whether this is an AI-related enforcement action or court case — reject it otherwise — then complete it from the official decision.`,
      },
      sources: [{ url: it.url, title: it.title, publisher: link.institution ?? link.name, source_type: 'authority_announcement', role: 'supporting', date: it.published?.slice(0, 10) ?? null, source_id: sourceId, origin: `collector:${sourceId}` }],
    }, COLLECTOR(sourceId));
    if (res.created) stats.created++; else stats.existing++;
  }
  return stats;
}

export const ENFORCEMENT_COLLECT = defineJob<z.ZodObject<{ source_id: z.ZodString }>, { fetcher?: Fetcher }>({
  type: 'enforcement_collect_source', label: 'Enforcement & Litigation Tracker: collect one source into the review queue (candidates only)', queue: 'collect', dataset: 'enforcement', area: 'observatories', class: 'A',
  payload: z.object({ source_id: z.string().min(1).max(200) }), leaseMinutes: 20, maxAttempts: 3, priority: 6,
  idempotencyKey: (p) => `enforcement-collect:${p.source_id}:${new Date().toISOString().slice(0, 10)}`,
  concurrencyKey: (p) => `source:${p.source_id}`,
  run: async (ctx, p) => {
    let r;
    try { r = await collectForTracker(ctx.db, p.source_id, { fetcher: ctx.deps?.fetcher, jobId: ctx.job.id }); }
    catch (e) { if (e instanceof NotCollectableError) throw new PermanentJobError(e.message, 'validation'); throw e; }
    await ctx.log(r.ok ? 'info' : 'warn', r.ok ? `${r.items} items, ${r.matched} matched, ${r.created} new candidates` : `${r.error_class}: ${r.error}`);
    if (!r.ok && ['network', 'http_5xx'].includes(r.error_class ?? '')) throw Object.assign(new Error(r.error ?? 'collection failed'), { errorClass: r.error_class });
    return r;
  },
});

/** Queue the tracker's collected sources (worker job; the frequency set for the source, monthly by default). */
export async function scheduleTrackerCollection(db: Db) {
  const rows = (await db.query<{ id: string }>(`SELECT s.id FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id
    WHERE l.dataset = 'enforcement' AND l.collect AND s.enabled AND s.access IN ('public','free_registration') AND s.auth_secret_name IS NULL ORDER BY s.id`)).rows;
  let queued = 0;
  for (const s of rows) if ((await ENFORCEMENT_COLLECT.enqueue(db, { source_id: s.id }, { sourceRegistryId: s.id })).created) queued++;
  return { sources: rows.length, queued };
}
