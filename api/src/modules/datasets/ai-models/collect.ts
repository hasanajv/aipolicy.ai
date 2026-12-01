// Collection of AI Models (WP3.1/WP3.2; docs/OBSERVATORIES.md §6–§7). Every linked source with `collect` on is read by its
// connector; items that pass the written rules become CANDIDATES in review (one per address or repository). Nothing is
// published; no AI is used; nothing is inferred:
//   * Hugging Face Hub (official developer organisations, sources.ts DEVELOPER_ORGS): one candidate per new repository that
//     is a release (NOT_A_RELEASE skips quantised copies and adapters). What the repository itself states is recorded with
//     the repository as its source: the developer (the organisation account), open weights (the repository publishes them),
//     the licence tag and the task, mapped to modalities by the written table HF_TASKS. The announcement date is NOT taken
//     from the repository's creation date: a person sets it from the model card or the announcement.
//   * Developers' newsrooms: an item becomes a candidate only when its title matches ANNOUNCEMENT (a written rule); only the
//     developer (the newsroom's owner), the address and the date of the post are recorded. A person decides whether it
//     announces a model, and rejects it otherwise.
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
import { newEntityId } from '../../entities/vocab.js';
import { cleanTitle, listingTitle } from '../../observatory/listing-title.js';
import { AI_MODELS } from './definition.js';
import { DEVELOPER_ORGS, MODEL_SOURCES, NOT_A_RELEASE, significantRepository, releaseKey, MODEL_FAMILY, type DeveloperOrg } from './sources.js';
import { DISCLOSURE_CHECKLIST } from './disclosure.js';

export const COLLECTOR = (sourceId: string) => ({ name: `ai-models collection (${sourceId})`, kind: 'system' as const });

/** Hugging Face task (pipeline_tag) → modalities the repository states (input and output together). */
export const HF_TASKS: Record<string, string[]> = {
  'text-generation': ['text'], 'text2text-generation': ['text'], 'image-text-to-text': ['text', 'image'], 'any-to-any': ['text', 'image', 'audio'],
  'text-to-image': ['text', 'image'], 'image-to-image': ['image'], 'text-to-video': ['text', 'video'], 'image-to-video': ['image', 'video'], 'video-text-to-text': ['text', 'video'],
  'automatic-speech-recognition': ['speech', 'text'], 'text-to-speech': ['text', 'speech'], 'text-to-audio': ['text', 'audio'], 'audio-text-to-text': ['audio', 'text'],
  'feature-extraction': ['embedding'], 'sentence-similarity': ['embedding'], 'image-feature-extraction': ['image', 'embedding'], 'robotics': ['robotics_action'],
};
/** Only items of the collection window are considered (the monthly cycle; a feed or a listing also returns older items). */
export const WINDOW_DAYS = 45;
const inWindow = (d: string | null | undefined, now: Date) => { const t = d ? new Date(d).getTime() : NaN; return !Number.isNaN(t) && t >= now.getTime() - WINDOW_DAYS * 864e5; };
/** A newsroom title that may announce a model (written rule; a person decides). */
export const ANNOUNCEMENT = /\b(introducing|announcing|meet|launch(es|ing)?|releas(e|es|ing)|now available|open[- ]weights?|model card|system card)\b/i;
/** Significant-release rule for newsrooms (v2, 1 Dec 2026): the title must also name a model family of the written list
 *  MODEL_FAMILY (sources.ts) — a generic "model" no longer qualifies ("Introducing Confidential Computing on … Model Vault"). */
const MODELISH = MODEL_FAMILY;

export const hfConnector: Connector = {
  id: 'huggingface-developer-models', label: 'Hugging Face Hub: models of official developer organisations', family: 'api', methods: ['api_json'], rowGuard: false,
  appliesTo: (s: ConnectorSource) => s.id === 'int-huggingface-hub-models',
  async collect(src, ctx) {
    const per = Math.min(Math.max(Number(src.connector_config?.per_org) || 5, 1), 20);
    const items: CollectedItem[] = [], documents: FetchedDocument[] = [], notes: string[] = [];
    for (const o of DEVELOPER_ORGS) {
      const url = `https://huggingface.co/api/models?author=${encodeURIComponent(o.org)}&sort=createdAt&direction=-1&limit=${per * 4}`;
      const res = await ctx.http.request(url, { accept: 'application/json' });
      if (!res.ok) { notes.push(`${o.org}: HTTP ${res.status}`); if (res.status >= 500 || res.status === 429) throw Object.assign(new Error(`HTTP ${res.status} from ${url}`), { status: res.status, errorClass: 'http_5xx' }); continue; }
      documents.push({ url, retrieval: res, role: 'response' });
      let n = 0;
      const releases = new Set<string>();
      for (const m of JSON.parse(res.body.toString('utf8')) as any[]) {
        const id = String(m?.id ?? '');
        if (!id.startsWith(`${o.org}/`) || m.private || NOT_A_RELEASE.test(id) || (m.tags ?? []).some((t: string) => /^base_model:(quantized|adapter|finetune|merge):/.test(t))) continue;
        if (!significantRepository(o, id)) continue;   // significant-release rule v2 (sources.ts)
        if (releases.has(releaseKey(id))) continue;     // one candidate per release, not per size variant
        releases.add(releaseKey(id));
        if (n >= per) break;
        n++;
        const licence = ((m.tags ?? []) as string[]).find((t) => t.startsWith('license:'))?.slice(8) ?? null;
        items.push({ url: `https://huggingface.co/${id}`, title: id.split('/')[1]!, published: m.createdAt ?? null, key: `hf:${id}`,
          fields: { org: o.org, repo: id, pipeline_tag: m.pipeline_tag ?? null, licence, gated: m.gated ?? null, created_at: m.createdAt ?? null } });
      }
      notes.push(`${o.org}: ${n} repositories`);
    }
    return { items, documents, notes };
  },
};
registerConnector(hfConnector);

async function developerEntity(db: Db, o: DeveloperOrg, by: string): Promise<string> {
  const cur = (await db.query<{ id: string }>(`SELECT coalesce(e.merged_into, e.id) AS id FROM ent_identifiers i JOIN ent_entities e ON e.id = i.entity_id WHERE i.scheme = 'huggingface:org' AND i.value = $1 AND e.status <> 'rejected' LIMIT 1`, [o.org])).rows[0];
  if (cur) return cur.id;
  const id = newEntityId(o.type);
  await db.query(`INSERT INTO ent_entities (id, type, name, country, language, attributes, status, confidence, origin, created_by, synced_at) VALUES ($1,$2,$3,$4,'en',$5::jsonb,'candidate','medium','aim_models',$6, now())`,
    [id, o.type, o.developer, o.country, JSON.stringify({ huggingface_org: o.org }), by]);
  await db.query(`INSERT INTO ent_identifiers (entity_id, scheme, value, source, created_by) VALUES ($1,'huggingface:org',$2,'modules/datasets/ai-models/sources.ts DEVELOPER_ORGS',$3)`, [id, o.org, by]);
  await db.query(`INSERT INTO ent_aliases (entity_id, alias, language, kind, source, created_by) VALUES ($1,$2,'en','name','ai-models developer list',$3)`, [id, o.developer, by]);
  await db.query(`INSERT INTO ent_changes (entity_id, actor, action, changes, note) VALUES ($1,$2,'created',$3::jsonb,$4)`,
    [id, by, JSON.stringify({ name: [null, o.developer], type: [null, o.type] }), `the developer of the official Hugging Face organisation ${o.org} (written list)`]);
  return id;
}

export type ModelStats = { source_id: string; ok: boolean; error: string | null; error_class: string | null; items: number; matched: number; created: number; existing: number; documents: number; outside_window?: number; refused?: number; notes: string[] };

export async function candidatesFromItems(db: Db, sourceId: string, items: CollectedItem[], stats: ModelStats, newsroom: { developer: string | null; name: string; country: string | null } | null, now = new Date()) {
  const by = COLLECTOR(sourceId).name;
  for (const raw of items) {
    if (!raw.url || !raw.title) continue;
    // A listing that prints the post's date in the link text: that date, and the title without it (listing-title.ts).
    const lt = sourceId === 'int-huggingface-hub-models' ? null : listingTitle(raw.title);
    const fetched = raw.title.replace(/\s+/g, ' ').trim();   // the link text as fetched: kept word for word as the source's quote
    const it = { ...raw, title: cleanTitle(lt?.date ? lt.title : raw.title), ...(lt?.date ? { published: lt.date } : {}) } as typeof raw & { url: string; title: string };
    if (!inWindow(it.published, now)) { stats.outside_window = (stats.outside_window ?? 0) + 1; continue; }
    if (sourceId === 'int-huggingface-hub-models') {
      const f = it.fields as any;
      const o = DEVELOPER_ORGS.find((x) => x.org === f.org);
      if (!o) continue;
      stats.matched++;
      // A release already held (another size variant collected in an earlier month) is not proposed again.
      if ((await db.query(`SELECT 1 FROM aim_models WHERE developer_name = $1 AND selection_basis LIKE $2 LIMIT 1`, [o.developer, `%release ${releaseKey(f.repo)};%`])).rows.length) { stats.existing++; continue; }
      const dev = await developerEntity(db, o, by);
      const mods = HF_TASKS[f.pipeline_tag ?? ''] ?? [];
      const res = await createRecord(db, AI_MODELS, {
        key: `collected:${it.key}`, origin: `collector:${sourceId}`, origin_ref: it.url,
        fields: { title: `${it.title} (${o.developer})`, country: o.country, model_name: it.title, developer_name: o.developer, developer_entity_id: dev,
          modalities: mods, modalities_source_url: mods.length ? it.url : null, weights_access: 'open_weights', weights_source_url: it.url, licence_stated: f.licence,
          model_card_url: it.url, selection_basis: `Hugging Face organisation ${o.org} (official account in the written list); release ${releaseKey(f.repo)}; task ${f.pipeline_tag ?? 'not stated'}`,
          review_note: `Repository ${f.repo} of ${o.developer}'s official Hugging Face organisation, created ${String(f.created_at ?? '').slice(0, 10) || 'on a date not given'}${f.gated ? ' (access gated: the licence must be accepted)' : ''}. Check that it is a model release (not a copy or a variant you do not track), set the announcement date from the model card or the developer's announcement, and record stated capabilities and benchmark results only with their quotation. ${DISCLOSURE_CHECKLIST}` },
        seedMatch: { developer_entity_id: 'created' },
        sources: [{ url: it.url, title: `${f.repo} (Hugging Face)`, publisher: o.developer, source_type: 'model_repository', role: 'establishes_status', date: String(f.created_at ?? '').slice(0, 10) || null, source_id: sourceId, origin: `collector:${sourceId}` }],
      }, COLLECTOR(sourceId));
      if (res.created) stats.created++; else stats.existing++;
      continue;
    }
    if (!ANNOUNCEMENT.test(it.title) || !MODELISH.test(`${it.title} ${it.summary ?? ''}`)) continue;
    stats.matched++;
    // Our title is neutral (the post's own words may praise or rank: they stay the source's title and are quoted only in
    // the stated fields, by a person, with their source).
    const title = `Possible model announcement: ${newsroom?.developer ?? newsroom?.name ?? sourceId}, ${it.published?.slice(0, 10) ?? 'date not given'}`;
    let res;
    try { res = await createRecord(db, AI_MODELS, {
      key: `collected:${it.url}`, origin: `collector:${sourceId}`, origin_ref: it.url,
      fields: { title, country: newsroom?.country && /^[A-Z]{2}$/.test(newsroom.country) ? newsroom.country : null, model_name: null, developer_name: newsroom?.developer ?? null,
        selection_basis: `newsroom title matched the written announcement rule`,
        review_note: `Post "${it.title.slice(0, 200)}" of ${newsroom?.name ?? sourceId} (${it.published?.slice(0, 10) ?? 'date not given'}). Decide whether it announces a model — reject it otherwise — then fill in the model from the post and the model card. ${DISCLOSURE_CHECKLIST}` },
      sources: [{ url: it.url, title: it.title, publisher: newsroom?.developer ?? newsroom?.name ?? null, source_type: 'developer_announcement', role: 'establishes_status', date: it.published?.slice(0, 10) ?? null, source_id: sourceId, origin: `collector:${sourceId}`, quote: fetched.slice(0, 1200), supports: 'the listing text as fetched' }],
    }, COLLECTOR(sourceId)); }
    catch (e) { stats.refused = (stats.refused ?? 0) + 1; stats.notes.push(`refused ${it.url}: ${(e as Error).message.slice(0, 160)}`); continue; }
    if (res.created) stats.created++; else stats.existing++;
  }
}

export async function collectModels(db: Db, sourceId: string, o: { fetcher?: Fetcher; jobId?: number | null } = {}): Promise<ModelStats> {
  const link = (await db.query<any>(`SELECT l.collect, s.access, s.name, s.country FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id WHERE l.dataset = 'ai-models' AND l.source_id = $1`, [sourceId])).rows[0];
  if (!link) throw new NotCollectableError(`${sourceId} is not a source of AI Models`);
  if (!link.collect) throw new NotCollectableError(`${sourceId} is read by a person for AI Models (collection is off)`);
  if (!collectable(link.access)) throw new NotCollectableError(`${sourceId}: only free public sources are collected`);
  const r = await collectSource(db, sourceId, { fetcher: o.fetcher, jobId: o.jobId ?? null, actor: 'ai-models collection', keepItems: true });
  const stats: ModelStats = { source_id: sourceId, ok: r.ok, error: r.error ?? null, error_class: r.error_class ?? null, items: r.items, matched: 0, created: 0, existing: 0, documents: r.documents, notes: r.notes };
  if (!r.ok) return stats;
  const dev = MODEL_SOURCES.find((s) => s.id === sourceId)?.developer ?? null;
  await candidatesFromItems(db, sourceId, r.all ?? [], stats, { developer: dev, name: link.name, country: link.country });
  return stats;
}

export const MODELS_COLLECT = defineJob<z.ZodObject<{ source_id: z.ZodString }>, { fetcher?: Fetcher }>({
  type: 'ai_models_collect_source', label: 'AI Models: collect one source into the review queue (candidates only; monthly cycle)', queue: 'collect', dataset: 'ai-models', area: 'observatories', class: 'A',
  payload: z.object({ source_id: z.string().min(1).max(200) }), leaseMinutes: 20, maxAttempts: 3, priority: 7,
  idempotencyKey: (p) => `ai-models-collect:${p.source_id}:${new Date().toISOString().slice(0, 7)}`,
  concurrencyKey: (p) => `source:${p.source_id}`,
  run: async (ctx, p) => {
    let r;
    try { r = await collectModels(ctx.db, p.source_id, { fetcher: ctx.deps?.fetcher, jobId: ctx.job.id }); }
    catch (e) { if (e instanceof NotCollectableError) throw new PermanentJobError(e.message, 'validation'); throw e; }
    await ctx.log(r.ok ? 'info' : 'warn', r.ok ? `${r.items} items, ${r.matched} matched, ${r.created} new candidates` : `${r.error_class}: ${r.error}`);
    if (!r.ok && ['network', 'http_5xx'].includes(r.error_class ?? '')) throw Object.assign(new Error(r.error ?? 'collection failed'), { errorClass: r.error_class });
    return r;
  },
});

export async function modelSourcesToCollect(db: Db) {
  return (await db.query<{ id: string }>(`SELECT s.id FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id
    WHERE l.dataset = 'ai-models' AND l.collect AND s.enabled AND s.access IN ('public','free_registration') AND s.auth_secret_name IS NULL ORDER BY s.id`)).rows.map((r) => r.id);
}
