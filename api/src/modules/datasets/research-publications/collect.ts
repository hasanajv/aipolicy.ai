// Collection of Research Publications (WP3.1/WP3.2; docs/OBSERVATORIES.md §6–§7): each linked source with `collect` on is
// read by its connector (connectors.ts), its documents are stored by the runner, and every item that passes the written
// selection rules becomes a CANDIDATE in review — one per publication (a publication already held under its DOI, arXiv or
// OpenAlex identifier is not added again). Nothing is published; no AI is used.
//
// Topic classification: the written keyword rules of the taxonomy (modules/observatories/taxonomy.ts) over the title and
// the abstract as published; basis "keyword_rule". A publication matching no topic is still kept when it came from a
// targeted OpenAlex query (its query is recorded as the selection basis); an arXiv listing item is kept only when it
// matches a topic of ARXIV_TOPIC_OBSERVATORIES.
//
// Institutions: an affiliation with a ROR identifier is matched to the canonical entity holding that identifier
// (ent_identifiers scheme 'ror'), or a candidate entity of type RINST is created for it (by identifier only, never by
// name similarity). The graph states "publication — authors affiliated with — institution" from these ids (AFFILIATION).
//
// SCHEDULE: only inside the monthly cycle (mode B). This file registers the job type; jobs/observatories-collect.ts queues it
// for the monthly update (Phase 4 wires that call into the cycle; nothing here runs on a timer).
import { z } from 'zod';
import type { Db } from '../../../db.js';
import type { Fetcher } from '../../../core/http.js';
import { collectSource, NotCollectableError } from '../../connectors/registry.js';
import { defineJob } from '../../jobs/registry.js';
import { PermanentJobError } from '../../jobs/queue.js';
import { collectable } from '../../sources/vocab.js';
import { createRecord } from '../../observatory/store.js';
import { newEntityId } from '../../entities/vocab.js';
import { classifyText, TAXONOMY_VERSION } from '../../observatories/taxonomy.js';
import { RESEARCH_PUBLICATIONS } from './definition.js';
import { ARXIV_ADMITTING_TOPICS, ARXIV_MAX_CANDIDATES } from './sources.js';
import type { PublicationFields } from './connectors.js';
import './connectors.js';

export const COLLECTOR = (sourceId: string) => ({ name: `research-publications collection (${sourceId})`, kind: 'system' as const });

/** The canonical entity of an institution by its ROR identifier; a candidate RINST entity is created when none holds it. */
async function institutionEntity(db: Db, a: { name: string; ror: string | null; country: string | null }, by: string): Promise<string | null> {
  if (!a.ror) return null;
  const ror = a.ror.replace('https://ror.org/', '');
  const cur = (await db.query<{ id: string }>(`SELECT coalesce(e.merged_into, e.id) AS id FROM ent_identifiers i JOIN ent_entities e ON e.id = i.entity_id WHERE i.scheme = 'ror' AND i.value = $1 AND e.status <> 'rejected' LIMIT 1`, [ror])).rows[0];
  if (cur) return cur.id;
  const id = newEntityId('RINST');
  await db.query(`INSERT INTO ent_entities (id, type, name, country, language, attributes, status, confidence, origin, created_by, synced_at)
      VALUES ($1,'RINST',$2,$3,'en',$4::jsonb,'candidate','medium','rp_publications',$5, now())`, [id, a.name.slice(0, 500), a.country, JSON.stringify({ ror: a.ror }), by]);
  await db.query(`INSERT INTO ent_identifiers (entity_id, scheme, value, source, created_by) VALUES ($1,'ror',$2,'OpenAlex affiliation (ROR identifier)',$3)`, [id, ror, by]);
  await db.query(`INSERT INTO ent_aliases (entity_id, alias, language, kind, source, created_by) VALUES ($1,$2,'en','name','OpenAlex affiliation',$3)`, [id, a.name.slice(0, 500), by]);
  await db.query(`INSERT INTO ent_changes (entity_id, actor, action, changes, note) VALUES ($1,$2,'created',$3::jsonb,$4)`,
    [id, by, JSON.stringify({ name: [null, a.name], type: [null, 'RINST'] }), `from the ROR identifier ${ror} of a publication's affiliation (no name matching)`]);
  return id;
}

/** The publication already held under one of its identifiers, if any. */
async function heldAs(db: Db, f: PublicationFields): Promise<string | null> {
  const r = (await db.query<{ id: string }>(`SELECT id FROM rp_publications WHERE ($1::text IS NOT NULL AND lower(doi) = lower($1)) OR ($2::text IS NOT NULL AND regexp_replace(arxiv_id, 'v\\d+$', '') = $2)
      OR ($3::text IS NOT NULL AND openalex_id = $3) LIMIT 1`, [f.doi, f.arxiv_id?.replace(/v\d+$/, '') ?? null, f.openalex_id])).rows[0];
  return r?.id ?? null;
}

export type PublicationStats = { source_id: string; ok: boolean; error: string | null; error_class: string | null; items: number; kept: number; created: number; existing: number; skipped_no_topic: number; documents: number; entities_created: number; skipped_cap?: number; notes: string[] };

/** Turn collected items into candidates (also used by tests with items in hand). */
export async function candidatesFromItems(db: Db, sourceId: string, all: PublicationFields[], stats: PublicationStats) {
  const by = COLLECTOR(sourceId).name;
  for (const f of all) {
    const text = `${f.title} ${f.abstract ?? ''}`;
    const allTopics = classifyText(text);
    const admitted = f.source === 'arxiv' ? allTopics.filter((t) => ARXIV_ADMITTING_TOPICS.includes(t.code)) : allTopics;
    // arXiv listings: an admitting topic rule must match, and at most ARXIV_MAX_CANDIDATES a run. OpenAlex: a work whose
    // abstract we hold must match a topic rule (the search engine's stemming admits unrelated works); one without an
    // abstract is kept for a person to judge by its title.
    if (!admitted.length && (f.source === 'arxiv' || f.abstract)) { stats.skipped_no_topic++; continue; }
    if (f.source === 'arxiv' && stats.kept >= ARXIV_MAX_CANDIDATES) { stats.skipped_cap = (stats.skipped_cap ?? 0) + 1; continue; }
    stats.kept++;
    if (await heldAs(db, f)) { stats.existing++; continue; }
    const key = f.arxiv_id ? `arxiv:${f.arxiv_id.replace(/v\d+$/, '')}` : f.doi ? `doi:${f.doi.toLowerCase()}` : `openalex:${f.openalex_id}`;
    const before = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ent_entities WHERE origin = 'rp_publications'`)).rows[0]!.n;
    const ents: string[] = [];
    for (const a of f.affiliations) { const e = await institutionEntity(db, a, by); if (e && !ents.includes(e)) ents.push(e); }
    stats.entities_created += (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ent_entities WHERE origin = 'rp_publications'`)).rows[0]!.n - before;
    const sources = [
      f.arxiv_id ? { url: `https://arxiv.org/abs/${f.arxiv_id.replace(/v\d+$/, '')}`, title: f.title, publisher: 'arXiv', source_type: 'repository_record', role: 'establishes_status', date: f.published_on, source_id: f.source === 'arxiv' ? sourceId : null, origin: `collector:${sourceId}` } : null,
      f.doi ? { url: `https://doi.org/${f.doi}`, title: f.title, publisher: f.venue, source_type: 'publisher_record', role: 'establishes_status', date: f.published_on, origin: `collector:${sourceId}` } : null,
      f.openalex_id ? { url: `https://openalex.org/${f.openalex_id}`, title: f.title, publisher: 'OpenAlex', source_type: 'bibliographic_index', role: 'supporting', date: f.published_on, source_id: f.source === 'openalex' ? sourceId : null, origin: `collector:${sourceId}` } : null,
      !f.arxiv_id && !f.doi && f.landing_url ? { url: f.landing_url, title: f.title, publisher: f.venue, source_type: 'other', role: 'supporting', date: f.published_on, origin: `collector:${sourceId}` } : null,
    ].filter(Boolean) as any[];
    const res = await createRecord(db, RESEARCH_PUBLICATIONS, {
      key, origin: `collector:${sourceId}`, origin_ref: f.landing_url,
      fields: {
        title: f.title, country: f.affiliations[0]?.country ?? null, authors: f.authors, affiliations: f.affiliations.map((a) => a.name), institution_entity_ids: ents,
        venue: f.venue, publication_type: f.publication_type, published_on: f.published_on, doi: f.doi, arxiv_id: f.arxiv_id, openalex_id: f.openalex_id, landing_url: f.landing_url,
        abstract: f.abstract, abstract_source_url: f.abstract_source_url, abstract_licence: f.abstract_licence, source_categories: f.source_categories,
        topics: allTopics.map((x) => x.code), topics_basis: allTopics.length ? 'keyword_rule' : null, open_access: f.open_access, language: f.language,
        selection_basis: `${f.query}; taxonomy v${TAXONOMY_VERSION}${allTopics.length ? `; matched ${allTopics.map((x) => `${x.code} (${x.matched.slice(0, 3).join(', ')})`).join('; ')}` : '; no topic rule matched'}`.slice(0, 1000),
        review_note: `Collected from ${sourceId} (${f.query}). Check the metadata against the publication's own record (arXiv or DOI page), confirm or correct the topics, then publish or reject.`,
      },
      sources,
    }, COLLECTOR(sourceId));
    if (res.created) stats.created++; else stats.existing++;
  }
}

export async function collectPublications(db: Db, sourceId: string, o: { fetcher?: Fetcher; jobId?: number | null } = {}): Promise<PublicationStats> {
  const link = (await db.query<any>(`SELECT l.collect, s.access FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id WHERE l.dataset = 'research-publications' AND l.source_id = $1`, [sourceId])).rows[0];
  if (!link) throw new NotCollectableError(`${sourceId} is not a source of Research Publications`);
  if (!link.collect) throw new NotCollectableError(`${sourceId} is read by a person for Research Publications (collection is off)`);
  if (!collectable(link.access)) throw new NotCollectableError(`${sourceId}: only free public sources are collected`);
  const r = await collectSource(db, sourceId, { fetcher: o.fetcher, jobId: o.jobId ?? null, actor: 'research-publications collection', keepItems: true });
  const stats: PublicationStats = { source_id: sourceId, ok: r.ok, error: r.error ?? null, error_class: r.error_class ?? null, items: r.items, kept: 0, created: 0, existing: 0, skipped_no_topic: 0, documents: r.documents, entities_created: 0, notes: r.notes };
  if (!r.ok) return stats;
  await candidatesFromItems(db, sourceId, (r.all ?? []).map((i) => i.fields as unknown as PublicationFields).filter((f) => f && f.title), stats);
  return stats;
}

export const PUBLICATIONS_COLLECT = defineJob<z.ZodObject<{ source_id: z.ZodString }>, { fetcher?: Fetcher }>({
  type: 'research_publications_collect_source', label: 'Research Publications: collect one source into the review queue (candidates only; monthly cycle)', queue: 'collect', dataset: 'research-publications', area: 'observatories', class: 'A',
  payload: z.object({ source_id: z.string().min(1).max(200) }), leaseMinutes: 20, maxAttempts: 3, priority: 7,
  idempotencyKey: (p) => `research-publications-collect:${p.source_id}:${new Date().toISOString().slice(0, 7)}`,
  concurrencyKey: (p) => `source:${p.source_id}`,
  run: async (ctx, p) => {
    let r;
    try { r = await collectPublications(ctx.db, p.source_id, { fetcher: ctx.deps?.fetcher, jobId: ctx.job.id }); }
    catch (e) { if (e instanceof NotCollectableError) throw new PermanentJobError(e.message, 'validation'); throw e; }
    await ctx.log(r.ok ? 'info' : 'warn', r.ok ? `${r.items} items, ${r.kept} kept, ${r.created} new candidates` : `${r.error_class}: ${r.error}`);
    if (!r.ok && ['network', 'http_5xx'].includes(r.error_class ?? '')) throw Object.assign(new Error(r.error ?? 'collection failed'), { errorClass: r.error_class });
    return r;
  },
});

/** The collected sources of Research Publications that are enabled and free (the monthly cycle queues one job each). */
export async function publicationSourcesToCollect(db: Db) {
  return (await db.query<{ id: string }>(`SELECT s.id FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id
    WHERE l.dataset = 'research-publications' AND l.collect AND s.enabled AND s.access IN ('public','free_registration') AND s.auth_secret_name IS NULL ORDER BY s.id`)).rows.map((r) => r.id);
}
