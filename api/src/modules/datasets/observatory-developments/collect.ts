// Collection of Field Developments (docs/OBSERVATORIES.md §6–§7). Every linked source with `collect` on is read by
// its connector; items that pass the written rules become CANDIDATES (one per address). Nothing is published; no AI;
// nothing is inferred:
//   * developers' newsrooms: a post becomes a "compute & infrastructure" candidate of the Frontier AI observatory only when
//     its TITLE matches COMPUTE_RULE, within the collection window. Recorded: the actor (the newsroom's owner), the date of
//     the post, its address and its title as the source's words. Our title is neutral.
//   * conference pages (int-observatory-conference-pages, connector below): each conference of the curated list whose
//     official page still carries its dates line word for word becomes a "conference" candidate of the AI Research
//     observatory, with that line as the source's words. A page that changed is noted, never guessed.
// SCHEDULE: only inside the monthly cycle (mode B); queued by jobs/observatories-collect.ts.
import { z } from 'zod';
import type { Db } from '../../../db.js';
import type { Fetcher } from '../../../core/http.js';
import { collectSource, NotCollectableError, registerConnector } from '../../connectors/registry.js';
import type { CollectedItem, Connector, ConnectorSource, FetchedDocument } from '../../connectors/types.js';
import { defineJob } from '../../jobs/registry.js';
import { PermanentJobError } from '../../jobs/queue.js';
import { collectable } from '../../sources/vocab.js';
import { createRecord } from '../../observatory/store.js';
import { listingTitle } from '../../observatory/listing-title.js';
import { OBSERVATORY_DEVELOPMENTS } from './definition.js';
import { CONFERENCES, pageText } from './conferences.js';
import { DEVELOPMENT_SOURCES } from './sources.js';

export const COLLECTOR = (sourceId: string) => ({ name: `observatory-developments collection (${sourceId})`, kind: 'system' as const });
export const CONFERENCE_SOURCE = 'int-observatory-conference-pages';
/** Only posts of the collection window are considered (a feed also returns older items). */
export const WINDOW_DAYS = 45;
/** A newsroom title that announces compute or infrastructure (written rule; a person decides). */
export const COMPUTE_RULE = /\b(data ?cent(er|re)s?|datacent(er|re)s?|supercomput\w*|GPUs?|TPUs?|compute|chips?|semiconductors?|clusters?|gigawatts?|megawatts?|accelerators?|AI factor(y|ies)|infrastructure|Blackwell|Vera Rubin|Trainium|Inferentia|Ironwood|Stargate)\b/i;
const inWindow = (d: string | null | undefined, now: Date) => { const t = d ? new Date(d).getTime() : NaN; return !Number.isNaN(t) && t >= now.getTime() - WINDOW_DAYS * 864e5 && t <= now.getTime() + 864e5; };

export const conferenceConnector: Connector = {
  id: 'observatory-conference-pages', label: 'Official pages of the curated conferences (dates line checked word for word)', family: 'html', methods: ['html_listing'], rowGuard: false,
  appliesTo: (s: ConnectorSource) => s.id === CONFERENCE_SOURCE,
  async collect(_src, ctx) {
    const items: CollectedItem[] = [], documents: FetchedDocument[] = [], notes: string[] = [];
    for (const c of CONFERENCES) {
      if (c.end < ctx.now.toISOString().slice(0, 10)) { notes.push(`${c.name}: already over (${c.end})`); continue; }
      const res = await ctx.http.request(c.url, { accept: 'text/html' });
      if (!res.ok) { notes.push(`${c.name}: HTTP ${res.status}`); continue; }
      documents.push({ url: c.url, retrieval: res, role: 'page', title: c.name });
      const found = pageText(res.body.toString('utf8')).includes(c.quote);
      notes.push(`${c.name}: dates line ${found ? 'found' : 'NOT found (the page changed: a person checks it)'}`);
      if (found) items.push({ url: c.url, title: c.name, published: null, key: `conference:${c.key}`, fields: { conference: c.key } });
    }
    return { items, documents, notes };
  },
};
registerConnector(conferenceConnector);

export type DevelopmentStats = { source_id: string; ok: boolean; error: string | null; error_class: string | null; items: number; matched: number; created: number; existing: number; documents: number; outside_window?: number; refused?: number; notes: string[] };

/** Turn collected items into candidates (also used by tests with items in hand). */
export async function candidatesFromItems(db: Db, sourceId: string, items: CollectedItem[], stats: DevelopmentStats, now = new Date()) {
  const by = COLLECTOR(sourceId);
  const src = DEVELOPMENT_SOURCES.find((s) => s.id === sourceId);
  for (const raw of items) {
    if (!raw.url || !raw.title) continue;
    const lt = sourceId === CONFERENCE_SOURCE ? null : listingTitle(raw.title);
    const it = (lt?.date ? { ...raw, title: lt.title, published: lt.date } : raw) as typeof raw & { url: string; title: string };
    let input;
    if (sourceId === CONFERENCE_SOURCE) {
      const c = CONFERENCES.find((x) => x.key === (it.fields as any)?.conference);
      if (!c) continue;
      stats.matched++;
      input = { key: `conference:${c.key}`, origin: `collector:${sourceId}`, origin_ref: c.url,
        fields: { title: `${c.name} — ${c.full_name}`, country: c.country, observatory: 'ai-research', kind: 'conference', actors: [c.organiser], event_date: c.start, end_date: c.end, location: c.location,
          source_url: c.url, source_publisher: c.organiser, source_quote: c.quote, evidence_status: 'scheduled_by_organiser', official_url: c.url,
          selection_basis: `curated conference list (conferences.ts, ${c.focus === 'ai_policy' ? 'AI policy' : 'AI research'}); dates line found on the official page`,
          review_note: `Official page ${c.url} still shows "${c.quote}" (checked by the collector). Check the dates and the place on the page, then publish or reject.` },
        sources: [{ url: c.url, title: c.name, publisher: c.organiser, source_type: 'official_page', role: 'establishes_status', date: now.toISOString().slice(0, 10), source_id: sourceId, origin: `collector:${sourceId}`, quote: c.quote, supports: 'dates and place' }] };
    } else {
      if (!inWindow(it.published, now)) { stats.outside_window = (stats.outside_window ?? 0) + 1; continue; }
      if (!COMPUTE_RULE.test(it.title)) continue;
      stats.matched++;
      const day = it.published?.slice(0, 10) ?? null;
      const actor = src?.actor ?? sourceId;
      const quote = it.title.replace(/\s+/g, ' ').trim().slice(0, 1200);
      input = { key: `collected:${it.url}`, origin: `collector:${sourceId}`, origin_ref: it.url,
        fields: { title: `${actor} — compute and infrastructure announcement${day ? ` (${day})` : ''}`, country: src?.country ?? null, observatory: src?.observatory ?? 'frontier-ai', kind: 'compute_infrastructure',
          actors: [actor], event_date: day, source_url: it.url, source_publisher: actor, source_quote: quote, evidence_status: 'announced_by_actor',
          selection_basis: `newsroom title matched the written compute and infrastructure rule (${(COMPUTE_RULE.exec(it.title) ?? [''])[0]})`,
          review_note: `Post "${quote.slice(0, 200)}" of ${actor} (${day ?? 'date not given'}). Decide whether it announces compute or infrastructure (chips, data centres, capacity) — reject it otherwise.${it.summary ? ` Feed summary: ${String(it.summary).replace(/\s+/g, ' ').slice(0, 300)}` : ''}` },
        sources: [{ url: it.url, title: it.title.slice(0, 500), publisher: actor, source_type: 'actor_announcement', role: 'establishes_status', date: day, source_id: sourceId, origin: `collector:${sourceId}`, quote, supports: 'the announcement' }] };
    }
    let res;
    try { res = await createRecord(db, OBSERVATORY_DEVELOPMENTS, input as any, by); }
    catch (e) { stats.refused = (stats.refused ?? 0) + 1; stats.notes.push(`refused ${it.url}: ${(e as Error).message.slice(0, 160)}`); continue; }
    if (res.created) stats.created++; else stats.existing++;
  }
}

export async function collectDevelopments(db: Db, sourceId: string, o: { fetcher?: Fetcher; jobId?: number | null; now?: Date } = {}): Promise<DevelopmentStats> {
  const link = (await db.query<any>(`SELECT l.collect, s.access FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id WHERE l.dataset = 'observatory-developments' AND l.source_id = $1`, [sourceId])).rows[0];
  if (!link) throw new NotCollectableError(`${sourceId} is not a source of Field Developments`);
  if (!link.collect) throw new NotCollectableError(`${sourceId} is read by a person for Field Developments (collection is off)`);
  if (!collectable(link.access)) throw new NotCollectableError(`${sourceId}: only free public sources are collected`);
  const r = await collectSource(db, sourceId, { fetcher: o.fetcher, jobId: o.jobId ?? null, actor: 'observatory-developments collection', keepItems: true });
  const stats: DevelopmentStats = { source_id: sourceId, ok: r.ok, error: r.error ?? null, error_class: r.error_class ?? null, items: r.items, matched: 0, created: 0, existing: 0, documents: r.documents, notes: r.notes };
  if (!r.ok) return stats;
  await candidatesFromItems(db, sourceId, r.all ?? [], stats, o.now);
  return stats;
}

export const DEVELOPMENTS_COLLECT = defineJob<z.ZodObject<{ source_id: z.ZodString }>, { fetcher?: Fetcher }>({
  type: 'observatory_developments_collect_source', label: 'Field Developments: collect one source into the review queue (candidates only; monthly cycle)', queue: 'collect', dataset: 'observatory-developments', area: 'observatories', class: 'A',
  payload: z.object({ source_id: z.string().min(1).max(200) }), leaseMinutes: 20, maxAttempts: 3, priority: 7,
  idempotencyKey: (p) => `observatory-developments-collect:${p.source_id}:${new Date().toISOString().slice(0, 7)}`,
  concurrencyKey: (p) => `source:${p.source_id}`,
  run: async (ctx, p) => {
    let r;
    try { r = await collectDevelopments(ctx.db, p.source_id, { fetcher: ctx.deps?.fetcher, jobId: ctx.job.id }); }
    catch (e) { if (e instanceof NotCollectableError) throw new PermanentJobError(e.message, 'validation'); throw e; }
    await ctx.log(r.ok ? 'info' : 'warn', r.ok ? `${r.items} items, ${r.matched} matched, ${r.created} new candidates` : `${r.error_class}: ${r.error}`);
    if (!r.ok && ['network', 'http_5xx'].includes(r.error_class ?? '')) throw Object.assign(new Error(r.error ?? 'collection failed'), { errorClass: r.error_class });
    return r;
  },
});

export async function developmentSourcesToCollect(db: Db) {
  return (await db.query<{ id: string }>(`SELECT s.id FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id
    WHERE l.dataset = 'observatory-developments' AND l.collect AND s.enabled AND s.access IN ('public','free_registration') AND s.auth_secret_name IS NULL ORDER BY s.id`)).rows.map((r) => r.id);
}
