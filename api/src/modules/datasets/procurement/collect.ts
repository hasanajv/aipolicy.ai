// Collection for the AI Procurement & Vendor Database (M3.7), on the shared connector interface and HTTP client
// (M4.3): each linked source with `collect` on (obs_dataset_sources) is read by its connector (connectors.ts: TED, OCDS
// release packages, USAspending), its responses are stored by the runner by their licence (M4.4), and every notice that
// the written selection rule picks (selection.ts: keywords in several languages and classification codes) becomes a
// CANDIDATE in review — one candidate per notice, never two. Nothing is published; no AI is used.
//
// A candidate copies only what the notice states: the stage it shows (a tender notice gives a tender, never an award),
// the authority, identifiers, the supplier(s) of an award notice, the value with its currency, its kind and the notice
// as its source, codes, dates, procedure. It never fills the developer, the use of the system, the sector or a clause;
// the technology only by a keyword rule (marked "keyword rule", a warning until a person confirms it). Entities are
// matched by exact name (an alias of one existing entity of the right type and country); none is created here.
import { z } from 'zod';
import type { Db } from '../../../db.js';
import type { Fetcher } from '../../../core/http.js';
import { collectSource, NotCollectableError } from '../../connectors/registry.js';
import { defineJob } from '../../jobs/registry.js';
import { PermanentJobError } from '../../jobs/queue.js';
import { collectable } from '../../sources/vocab.js';
import { createRecord, type Actor } from '../../observatory/store.js';
import { PROCUREMENT } from './definition.js';
import { selectNotice, technologyByRule } from './selection.js';
import type { Notice } from './connectors.js';
import type { Config } from '../../../config.js';
import { resolveSecret } from '../../config/store.js';
import { secretDef } from '../../config/registry.js';
import './connectors.js';

export const COLLECTOR = (sourceId: string): Actor => ({ name: `procurement collection (${sourceId})`, kind: 'system' });

/** One existing entity whose name or alias is exactly this name (folded), of the allowed types and the country (or none). */
export async function entityByName(db: Db, name: string | null, types: string[], country: string | null): Promise<string | null> {
  if (!name?.trim()) return null;
  const rows = (await db.query<{ id: string }>(`SELECT DISTINCT e.id FROM ent_entities e LEFT JOIN ent_aliases a ON a.entity_id = e.id
    WHERE e.type = ANY($2::text[]) AND e.status NOT IN ('merged','rejected') AND (e.country IS NULL OR $3::text IS NULL OR e.country = $3)
      AND (aip_fold(e.name) = aip_fold($1) OR a.alias_fold = aip_fold($1)) LIMIT 2`, [name.trim(), types, country])).rows;
  return rows.length === 1 ? rows[0]!.id : null;
}

/** The candidate fields of a notice (only what it states). */
export function fieldsOf(n: Notice, sel: { basis: string }) {
  const award = n.stage === 'award' || n.stage === 'contract';
  const tech = technologyByRule(`${n.title ?? ''} ${n.description ?? ''}`);
  const single = award && n.suppliers.length === 1;
  return {
    title: (n.title ?? n.notice_id ?? 'Procurement notice').slice(0, 300), country: n.country,
    procurement_stage: n.stage, tender_status: n.stage === 'planning' ? n.tender_status ?? 'planned' : n.tender_status ?? 'not_stated', contract_status: award ? n.contract_status ?? 'not_stated' : null,
    procurement_id: n.procurement_id?.slice(0, 300) ?? null, notice_id: n.notice_id?.slice(0, 300) ?? null, contract_id: award ? n.contract_id?.slice(0, 300) ?? null : null,
    authority_name: n.authority?.slice(0, 300) ?? null, procuring_org_name: n.procuring_org?.slice(0, 300) ?? null,
    supplier_name: single ? n.suppliers[0]!.slice(0, 300) : null, other_suppliers: award && !single ? n.suppliers.slice(0, 60) : [],
    description_original: n.description?.slice(0, 8000) ?? null, description_language: n.language?.slice(0, 12) ?? null,
    procurement_category: n.category, classification_codes: n.codes.slice(0, 60), procurement_method: n.method,
    technology: tech, technology_basis: tech ? 'keyword_rule' : null,
    value_amount: n.value && n.url ? n.value.amount : null, value_currency: n.value && n.url ? n.value.currency : null, value_type: n.value && n.url ? n.value.type : null, value_source_url: n.value && n.url ? n.url : null,
    tender_published_on: n.stage === 'tender' || n.stage === 'planning' ? n.published : null, tender_deadline: n.stage === 'tender' ? n.deadline : null,
    award_date: award ? n.award_date : null, contract_start: n.contract_start, contract_end: n.contract_end, renewal_options: n.renewal?.slice(0, 2000) ?? null,
    status_as_of: n.published, deployment_status: 'not_evidenced', selection_basis: sel.basis.slice(0, 1000),
  };
}

/**
 * The key of a source that needs one (connector_config.secret, e.g. SAM.gov's 'api_data_gov_key'), for SERVER-SIDE use
 * only: through the configuration centre's resolveSecret when the configuration is at hand (the environment variable
 * wins there), else the environment variable alone. Undefined without a key: the source then stays off.
 */
export async function sourceKey(db: Db, secretName: string, cfg?: Config | null, env: NodeJS.ProcessEnv = process.env): Promise<string | undefined> {
  const def = secretDef(secretName);
  if (!def) return undefined;
  if (cfg) return resolveSecret(db, cfg, secretName, env);
  return env[def.envVar]?.trim() || undefined;
}
const secretOf = (config: unknown) => { const s = (config as { secret?: unknown } | null)?.secret; return typeof s === 'string' && s ? s : null; };

export async function collectForProcurement(db: Db, sourceId: string, o: { fetcher?: Fetcher; jobId?: number | null; now?: Date; cfg?: Config | null; env?: NodeJS.ProcessEnv } = {}) {
  const link = (await db.query<any>(`SELECT l.collect, s.name, s.country, s.enabled, s.access, s.connector_config FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id
    WHERE l.dataset = 'procurement' AND l.source_id = $1`, [sourceId])).rows[0];
  if (!link) throw new NotCollectableError(`${sourceId} is not a source of the AI Procurement & Vendor Database`);
  if (!link.collect) throw new NotCollectableError(`${sourceId} is read by a person for the procurement database (collection is off)`);
  if (!collectable(link.access)) throw new NotCollectableError(`${sourceId}: only free public sources are collected`);
  // A source that needs a key (SAM.gov) stays off until the owner has stored it: nothing is requested without it.
  const secretName = secretOf(link.connector_config);
  const secret = secretName ? await sourceKey(db, secretName, o.cfg, o.env) : undefined;
  if (secretName && !secret) throw new NotCollectableError(`${sourceId}: switched off until the owner stores the ${secretDef(secretName)?.label ?? secretName} in the configuration centre`);
  const r = await collectSource(db, sourceId, { fetcher: o.fetcher, jobId: o.jobId ?? null, actor: 'procurement collection', keepItems: true, now: o.now, secret });
  const stats = { source_id: sourceId, ok: r.ok, error: r.error ?? null, error_class: r.error_class ?? null, items: r.items, selected: 0, not_selected: 0, created: 0, existing: 0, already_cited: 0, no_address: 0, failed: [] as string[], documents: r.documents };
  if (!r.ok) return stats;
  for (const it of r.all ?? []) {
    const n = it.fields?.notice as Notice | undefined;
    if (!n) continue;
    const sel = selectNotice({ title: n.title, description: n.description, codes: n.codes });
    if (!sel.selected) { stats.not_selected++; continue; }
    stats.selected++;
    if (!n.url) { stats.no_address++; continue; }
    const key = `collected:${sourceId}:${n.key}`;
    if (!(await db.query(`SELECT 1 FROM obs_records WHERE key = $1`, [key])).rows.length
      && (await db.query(`SELECT 1 FROM obs_sources s JOIN obs_records o ON o.id = s.record_id WHERE o.dataset = 'procurement' AND aip_url_key(s.url) = aip_url_key($1) LIMIT 1`, [n.url])).rows.length) { stats.already_cited++; continue; }
    const same = n.procurement_id ? (await db.query<{ id: string }>(`SELECT o.id FROM obs_records o JOIN pr_procurements x ON x.id = o.id WHERE x.procurement_id = $1 AND o.key <> $2 ORDER BY o.created_at LIMIT 5`, [n.procurement_id, key])).rows.map((x) => x.id) : [];
    const f = fieldsOf(n, sel);
    const authority = await entityByName(db, f.authority_name, ['AUTH', 'INST', 'DEPT'], f.country);
    const supplier = await entityByName(db, f.supplier_name, ['CO', 'ORG'], null);
    const award = n.stage === 'award' || n.stage === 'contract';
    const note = [`Collected from ${link.name} (${n.published ?? 'date not given'}). Selected by the written rule: ${sel.basis}.`,
      `Decide whether this is a procurement of AI — reject it otherwise. The notice shows the stage "${n.stage}"${award ? '' : ': a tender is not an award'}.`,
      award && n.suppliers.length > 1 ? `The notice names ${n.suppliers.length} suppliers (listed under "Other suppliers"): one record per contract — split or choose the supplier from the notice.` : null,
      n.stage_note ?? null, same.length ? `Same procurement identifier as ${same.join(', ')}: check for a duplicate (the tender and its award are separate notices).` : null,
      'Fill the sector and the five clauses (quote a disclosed clause from the documents, or mark it not disclosed); the developer and the use of the system only from a source that states them.'].filter(Boolean).join(' ');
    try {
      const res = await createRecord(db, PROCUREMENT, {
        key, origin: `collector:${sourceId}`, origin_ref: n.url,
        methodNote: `collected by connector from ${sourceId}; fields copied from the notice as published; technology by keyword rule; not yet reviewed`,
        fields: { ...f, authority_entity_id: authority, supplier_entity_id: award ? supplier : null, review_note: note },
        seedMatch: { authority_entity_id: 'same_name', supplier_entity_id: 'same_name' },
        sources: [{ url: n.url, title: n.title?.slice(0, 600) ?? null, publisher: n.publisher, source_type: n.source_type, role: 'establishes_status', date: n.published, language: n.language, source_id: sourceId, origin: `collector:${sourceId}` }],
      }, COLLECTOR(sourceId));
      if (res.created) stats.created++; else stats.existing++;
    } catch (e) { const x = e as Error & { extra?: { field?: string; message?: string } }; stats.failed.push(`${n.key}: ${x.message}${x.extra?.field ? ` (${x.extra.field}: ${x.extra.message ?? ''})` : ''}`.slice(0, 240)); }
  }
  return stats;
}

export const PROCUREMENT_COLLECT = defineJob<z.ZodObject<{ source_id: z.ZodString }>, { fetcher?: Fetcher; cfg?: Config }>({
  type: 'procurement_collect_source', label: 'AI Procurement & Vendor Database: collect one source into the review queue (candidates only)', queue: 'collect', dataset: 'procurement', area: 'observatories', class: 'A',
  payload: z.object({ source_id: z.string().min(1).max(200) }), leaseMinutes: 30, maxAttempts: 3, priority: 6,
  idempotencyKey: (p) => `procurement-collect:${p.source_id}:${new Date().toISOString().slice(0, 10)}`,
  concurrencyKey: (p) => `source:${p.source_id}`,
  run: async (ctx, p) => {
    let r;
    try { r = await collectForProcurement(ctx.db, p.source_id, { fetcher: ctx.deps?.fetcher, jobId: ctx.job.id, cfg: ctx.deps?.cfg ?? null }); }
    catch (e) { if (e instanceof NotCollectableError) throw new PermanentJobError(e.message, 'validation'); throw e; }
    await ctx.log(r.ok ? 'info' : 'warn', r.ok ? `${r.items} notices, ${r.selected} selected, ${r.created} new candidates` : `${r.error_class}: ${r.error}`);
    if (!r.ok && ['network', 'http_5xx'].includes(r.error_class ?? '')) throw Object.assign(new Error(r.error ?? 'collection failed'), { errorClass: r.error_class });
    return r;
  },
});

/**
 * Queue the database's collected sources that are due (worker job procurement-collect, daily): a source is due when its
 * last collection attempt is older than its frequency (default weekly; the connectors read the last 8 days). `all`
 * queues every collected source now (the admin's "Queue collection"). A source that needs a key (connector_config.secret:
 * SAM.gov) is queued only once the key resolves (configuration centre, environment wins); until then it is listed in
 * `waiting_for_key` and nothing is requested.
 */
export async function scheduleProcurementCollection(db: Db, o: { all?: boolean; cfg?: Config | null; env?: NodeJS.ProcessEnv } = {}) {
  const due = (await db.query<{ id: string; connector_config: unknown }>(`SELECT s.id, s.connector_config FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id
    WHERE l.dataset = 'procurement' AND l.collect AND s.enabled AND s.access IN ('public','free_registration') AND s.auth_secret_name IS NULL
      AND ($1::boolean OR coalesce((SELECT max(a.started_at) FROM src_attempts a WHERE a.source_id = s.id AND a.kind = 'collection'), '-infinity'::timestamptz)
        < now() - make_interval(hours => coalesce(s.frequency_hours, 168)) + interval '1 hour')
    ORDER BY s.id`, [!!o.all])).rows;
  const rows: typeof due = [], waiting: string[] = [];
  for (const s of due) { const n = secretOf(s.connector_config); if (n && !(await sourceKey(db, n, o.cfg, o.env))) waiting.push(s.id); else rows.push(s); }
  let queued = 0;
  for (const s of rows) if ((await PROCUREMENT_COLLECT.enqueue(db, { source_id: s.id }, { sourceRegistryId: s.id })).created) queued++;
  return { sources: rows.length, queued, waiting_for_key: waiting };
}
