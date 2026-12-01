// Collection for the AI Impact Assessment Registry (M3.11), on the shared connector interface and HTTP client (M4.3):
// each linked source with `collect` on (obs_dataset_sources) is read by its connector (connectors.ts: Canada's Open
// Government Portal, the "aia" collection), its responses are stored by the runner by their licence (M4.4), and every
// published assessment becomes a CANDIDATE in review — one candidate per dataset, never two, and none when the address
// is already cited by a record of the registry (for example a candidate from the Algorithm Register seed). Nothing is
// published; no AI is used.
//
// A candidate copies only what the catalogue states: the title, the institution, the publication date, the dataset page
// (the official register entry, which establishes that the assessment was published) and the English assessment
// document as published. The kind (an algorithmic impact assessment) and the framework (the Directive on Automated
// Decision-Making) are what the "aia" collection is defined as: stated by the source. It never fills the completion
// status, the impact level, a conclusion or a content item: a person reads them in the document. Entities are matched by
// exact name (an alias of one existing entity of the right type and country); none is created here.
import { z } from 'zod';
import type { Db } from '../../../db.js';
import type { Fetcher } from '../../../core/http.js';
import { collectSource, NotCollectableError } from '../../connectors/registry.js';
import { defineJob } from '../../jobs/registry.js';
import { PermanentJobError } from '../../jobs/queue.js';
import { collectable } from '../../sources/vocab.js';
import { createRecord, type Actor } from '../../observatory/store.js';
import { IMPACT_ASSESSMENTS } from './definition.js';
import type { PublishedAssessment } from './connectors.js';
import './connectors.js';

export const COLLECTOR = (sourceId: string): Actor => ({ name: `impact assessment collection (${sourceId})`, kind: 'system' });

/** One existing entity whose name or alias is exactly this name (folded), of the allowed types and the country (or none). */
export async function entityByName(db: Db, name: string | null, types: string[], country: string | null): Promise<string | null> {
  if (!name?.trim()) return null;
  const rows = (await db.query<{ id: string }>(`SELECT DISTINCT e.id FROM ent_entities e LEFT JOIN ent_aliases a ON a.entity_id = e.id
    WHERE e.type = ANY($2::text[]) AND e.status NOT IN ('merged','rejected') AND (e.country IS NULL OR $3::text IS NULL OR e.country = $3)
      AND (aip_fold(e.name) = aip_fold($1) OR a.alias_fold = aip_fold($1)) LIMIT 2`, [name.trim(), types, country])).rows;
  return rows.length === 1 ? rows[0]!.id : null;
}

/** An address already cited by a record of the registry (the same document never makes two candidates). */
export async function alreadyCited(db: Db, url: string, exceptKey?: string) {
  return (await db.query(`SELECT 1 FROM obs_sources s JOIN obs_records o ON o.id = s.record_id WHERE o.dataset = 'impact-assessments' AND aip_url_key(s.url) = aip_url_key($1)
    AND ($2::text IS NULL OR o.key <> $2) LIMIT 1`, [url, exceptKey ?? null])).rows.length > 0;
}

/** The candidate fields of a published Canadian AIA (only what the catalogue states). */
export function fieldsOfPublished(a: PublishedAssessment) {
  return {
    title: (a.title ?? 'Algorithmic Impact Assessment').slice(0, 300), country: 'CA',
    assessment_type: 'algorithmic_impact', type_basis: 'stated_by_source', legal_framework: 'ca_directive_adm', legal_framework_detail: 'Directive on Automated Decision-Making (Treasury Board of Canada)',
    completion_status: 'not_stated', published_on: a.published, authority_name: a.authority?.slice(0, 300) ?? null,
    document_title: a.document?.title?.slice(0, 600) ?? null, document_url: a.document?.url ?? null, document_availability: a.document ? 'published' : 'not_stated', document_language: a.document ? 'en' : null,
    status_as_of: a.modified ?? a.published,
    selection_basis: 'Open Government Portal collection "aia" (published Algorithmic Impact Assessment results)',
  };
}

export async function collectForAssessments(db: Db, sourceId: string, o: { fetcher?: Fetcher; jobId?: number | null; now?: Date } = {}) {
  const link = (await db.query<any>(`SELECT l.collect, s.name, s.country, s.enabled, s.access FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id
    WHERE l.dataset = 'impact-assessments' AND l.source_id = $1`, [sourceId])).rows[0];
  if (!link) throw new NotCollectableError(`${sourceId} is not a source of the AI Impact Assessment Registry`);
  if (!link.collect) throw new NotCollectableError(`${sourceId} is read by a person or through the Algorithm Register for the impact assessment registry (collection is off)`);
  if (!collectable(link.access)) throw new NotCollectableError(`${sourceId}: only free public sources are collected`);
  const r = await collectSource(db, sourceId, { fetcher: o.fetcher, jobId: o.jobId ?? null, actor: 'impact assessment collection', keepItems: true, now: o.now });
  const stats = { source_id: sourceId, ok: r.ok, error: r.error ?? null, error_class: r.error_class ?? null, items: r.items, excluded: 0, created: 0, existing: 0, already_cited: 0, failed: [] as string[], documents: r.documents };
  if (!r.ok) return stats;
  for (const it of r.all ?? []) {
    const a = it.fields?.assessment as PublishedAssessment | undefined;
    if (!a) continue;
    if (a.excluded) { stats.excluded++; continue; }
    const key = `collected:${sourceId}:${a.key}`;
    const exists = (await db.query(`SELECT 1 FROM obs_records WHERE key = $1`, [key])).rows.length > 0;
    if (!exists && (await alreadyCited(db, a.url) || (a.document && await alreadyCited(db, a.document.url)))) { stats.already_cited++; continue; }
    const f = fieldsOfPublished(a);
    const authority = await entityByName(db, f.authority_name, ['AUTH', 'INST', 'DEPT', 'ORG'], 'CA');
    const note = [`Collected from ${link.name} (dataset published ${a.published ?? 'date not given'}). Selected by the written rule: the dataset belongs to the portal's "aia" collection.`,
      a.document ? null : 'The catalogue lists no English assessment document: find it, or record the availability as stated.',
      'Read the document: record the completion status, the impact level verbatim as the document states it (never computed from the questionnaire answers), the system assessed, and the six contents (quote each from the document, or mark it not stated).',
      a.other_files.length ? `Other files of the dataset: ${a.other_files.join('; ').slice(0, 400)} (a peer review names an independent reviewer only where it says who reviewed).` : null,
      'Fill the summary in our own words: an assessment is not proof that the system is lawful, safe or fair.'].filter(Boolean).join(' ');
    const sources = [{ url: a.url, title: a.title?.slice(0, 600) ?? null, publisher: a.authority, source_type: 'official_register', role: 'establishes_status', date: a.published, language: 'en', source_id: sourceId, origin: `collector:${sourceId}` },
      ...(a.document ? [{ url: a.document.url, title: a.document.title?.slice(0, 600) ?? null, publisher: a.authority, source_type: 'assessment_document', role: 'supporting', date: a.published, language: 'en', source_id: sourceId, origin: `collector:${sourceId}` }] : [])];
    try {
      const res = await createRecord(db, IMPACT_ASSESSMENTS, {
        key, origin: `collector:${sourceId}`, origin_ref: a.url,
        methodNote: `collected by connector from ${sourceId}; fields copied from the catalogue entry as published; not yet reviewed`,
        fields: { ...f, authority_entity_id: authority, review_note: note }, seedMatch: { authority_entity_id: 'same_name' }, sources,
      }, COLLECTOR(sourceId));
      if (res.created) stats.created++; else stats.existing++;
    } catch (e) { const x = e as Error & { extra?: { field?: string; message?: string } }; stats.failed.push(`${a.key}: ${x.message}${x.extra?.field ? ` (${x.extra.field}: ${x.extra.message ?? ''})` : ''}`.slice(0, 240)); }
  }
  return stats;
}

export const ASSESSMENT_COLLECT = defineJob<z.ZodObject<{ source_id: z.ZodString }>, { fetcher?: Fetcher }>({
  type: 'impact_assessment_collect_source', label: 'AI Impact Assessment Registry: collect one source into the review queue (candidates only)', queue: 'collect', dataset: 'impact-assessments', area: 'observatories', class: 'A',
  payload: z.object({ source_id: z.string().min(1).max(200) }), leaseMinutes: 30, maxAttempts: 3, priority: 6,
  idempotencyKey: (p) => `impact-assessment-collect:${p.source_id}:${new Date().toISOString().slice(0, 10)}`,
  concurrencyKey: (p) => `source:${p.source_id}`,
  run: async (ctx, p) => {
    let r;
    try { r = await collectForAssessments(ctx.db, p.source_id, { fetcher: ctx.deps?.fetcher, jobId: ctx.job.id }); }
    catch (e) { if (e instanceof NotCollectableError) throw new PermanentJobError(e.message, 'validation'); throw e; }
    await ctx.log(r.ok ? 'info' : 'warn', r.ok ? `${r.items} datasets, ${r.created} new candidates, ${r.already_cited} already cited` : `${r.error_class}: ${r.error}`);
    if (!r.ok && ['network', 'http_5xx'].includes(r.error_class ?? '')) throw Object.assign(new Error(r.error ?? 'collection failed'), { errorClass: r.error_class });
    return r;
  },
});

/**
 * Queue the registry's collected sources that are due (worker job impact-assessments-collect, daily): a source is due
 * when its last collection attempt is older than its frequency (the frequency set for the source, monthly by default). `all` queues every collected source now
 * (the admin's "Queue collection"). Sources that need a key are left out.
 */
export async function scheduleAssessmentCollection(db: Db, o: { all?: boolean } = {}) {
  const rows = (await db.query<{ id: string }>(`SELECT s.id FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id
    WHERE l.dataset = 'impact-assessments' AND l.collect AND s.enabled AND s.access IN ('public','free_registration') AND s.auth_secret_name IS NULL
      AND ($1::boolean OR coalesce((SELECT max(a.started_at) FROM src_attempts a WHERE a.source_id = s.id AND a.kind = 'collection'), '-infinity'::timestamptz)
        < now() - make_interval(hours => coalesce(s.frequency_hours, 168)) + interval '1 hour')
    ORDER BY s.id`, [!!o.all])).rows;
  let queued = 0;
  for (const s of rows) if ((await ASSESSMENT_COLLECT.enqueue(db, { source_id: s.id }, { sourceRegistryId: s.id })).created) queued++;
  return { sources: rows.length, queued };
}
