// Public API of the six intelligence observatories (aipolicy 2.0, WP3.1; docs/OBSERVATORIES.md §9; spec Pillar 2).
// Read-only; PUBLISHED records only (the Knowledge Engine's public filter, ke_public_records, per database); no AI.
//
//   GET /v1/observatories                          the six: key, name, status, published records, latest update; DRAFT wording
//   GET /v1/observatories/{key}                    one: scope, inclusion rules, taxonomy, draws (rules in words), outputs,
//                                                  collection status, published records and the latest 20 of them
//   GET /v1/observatories/{key}/records            its published records: topic, dataset, country, year_from, year_to, q
//                                                  (and for ai-risk: evidence, category), page, pageSize ≤ 100
//   GET /v1/observatories/{key}/outputs/{output}   one output as a deterministic query (tables, timelines, profiles,
//                                                  counts); a summary output says it is not generated (AI is off)
// key = frontier-ai, ai-safety, ai-risk, ai-geopolitics, ai-socioeconomic, ai-research (the site's observatory addresses).
// An observatory whose ds_datasets row is not 'in_development' answers 404 (the rollback switch).
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import { INTEL_OBSERVATORIES, intelObservatory, type IntelObservatory } from '../modules/observatories/definitions.js';
import { listRecords, runOutput, OutputError } from '../modules/observatories/outputs.js';
import { lensSql } from '../modules/observatories/draws.js';
import { TOPICS, RISK_EVIDENCE } from '../modules/observatories/taxonomy.js';

const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());
/**
 * How long GET /v1/observatories reuses the six observatories' counts (ms). WP7.2 load test (docs/OPERATIONS.md §9.8):
 * each count is one large statement over the record views whose PLANNING alone takes ~0.1 s, so the list took 0.66 s
 * alone and 1.5–1.8 s with eight visitors. The answer already says `Cache-Control: public, max-age=300`, so a browser
 * or proxy may show counts up to five minutes old anyway; 60 s here adds nothing new. Only the counts are reused: which
 * observatories are listed (the ds_datasets rollback switch) and their texts are read on every request, and
 * /v1/observatories/{key} and the record lists always count afresh.
 */
export const OBSERVATORY_COUNTS_TTL_MS = 60_000;

export function observatoriesRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  const rowOf = async (o: IntelObservatory) => (await db.query<any>(`SELECT id, name, short_name, status, public, description, coverage, update_policy, limitations, licence, licence_name, licence_url, citation, updated_at FROM ds_datasets WHERE id = $1`, [o.id])).rows[0] ?? null;
  type Live = { records: number; latest_record_date: string | null; own_published: number };
  // One shared computation at a time (concurrent requests wait for the same one), dropped after the TTL or on failure.
  let counts: { at: number; p: Promise<Map<string, Live>> } | null = null;
  const allCounts = () => {
    if (counts && Date.now() - counts.at < OBSERVATORY_COUNTS_TTL_MS) return counts.p;
    const entry = { at: Date.now(), p: Promise.all(INTEL_OBSERVATORIES.map(async (o) => [o.slug, await live(o)] as const)).then((xs) => new Map<string, Live>(xs)) };
    entry.p.catch(() => { if (counts === entry) counts = null; });
    counts = entry;
    return entry.p;
  };
  const live = async (o: IntelObservatory): Promise<Live> => {
    const r = (await db.query<{ n: number; last: string | null }>(`SELECT count(*)::int AS n, max(x.date) AS last FROM (${lensSql(o.slug, true)}) x`)).rows[0]!;
    const own = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM obs_records WHERE dataset = ANY($1::text[]) AND state = 'published'`, [o.own])).rows[0]!.n;
    return { records: r.n, latest_record_date: r.last, own_published: own };
  };
  const cache = (c: any, s = 300) => c.header('Cache-Control', `public, max-age=${s}`);
  const fail = (c: any, e: unknown) => {
    if (e instanceof OutputError) return c.json({ error: 'invalid', field: e.field, message: e.message }, 400);
    throw e;
  };
  const head = (o: IntelObservatory, ds: any) => ({ id: o.slug, key: o.slug, dataset_id: o.id, name: ds.name, short_name: ds.short_name, position: o.position, status: ds.status, wording: o.wording,
    description: ds.description, api: `/v1/observatories/${o.slug}` });

  app.get('/', async (c) => {
    const [rows, live6] = await Promise.all([Promise.all(INTEL_OBSERVATORIES.map(rowOf)), allCounts()]);
    const items = [];
    for (const [i, o] of INTEL_OBSERVATORIES.entries()) {
      const ds = rows[i];
      if (!ds || ds.status !== 'in_development') continue;
      items.push({ ...head(o, ds), ...live6.get(o.slug)! });
    }
    cache(c);
    return c.json({ items, wording: 'draft', note: 'DRAFT wording. Observatories are views over the published records of the aipolicy databases and two record types of their own (AI models, research publications); collection of new records runs once a month.' });
  });

  const one = async (c: any) => {
    const o = intelObservatory(c.req.param('key'));
    const ds = o && await rowOf(o);
    if (!o || !ds || ds.status !== 'in_development') return null;
    return { o, ds };
  };

  app.get('/:key', async (c) => {
    const x = await one(c);
    if (!x) return c.json({ error: 'not_found' }, 404);
    const { o, ds } = x;
    const counts = await live(o);
    const latest = await listRecords(db, o.slug, { pageSize: '20' });
    const collection = (await db.query<{ last: string | null }>(`SELECT max(a.started_at) AS last FROM src_attempts a JOIN obs_dataset_sources l ON l.source_id = a.source_id
      WHERE l.dataset = ANY($1::text[]) AND l.collect AND a.kind = 'collection' AND a.ok`, [o.own])).rows[0]!.last;
    cache(c);
    return c.json({ ...head(o, ds), ...counts, coverage: ds.coverage, update_policy: ds.update_policy, limitations: ds.limitations, licence: ds.licence ? { id: ds.licence, name: ds.licence_name, url: ds.licence_url } : null,
      citation: ds.citation, monitors: o.monitors, inclusion: o.inclusion, topics: TOPICS[o.slug].map((t) => ({ code: t.code, label: t.label, definition: t.definition, keywords: t.keywords })),
      ...(o.slug === 'ai-risk' ? { evidence_kinds: RISK_EVIDENCE } : {}),
      draws: o.draws, outputs: o.outputs.map((x2) => ({ ...x2, api: `/v1/observatories/${o.slug}/outputs/${x2.id}` })), monthly_ai_task: { task: o.aiTask, outputs: o.aiOutputs, enabled: false },
      own_record_types: o.own.map((d) => ({ dataset: d, api: `/v1/${d}` })),
      collection: { last_successful: iso(collection), schedule: 'monthly cycle', note: collection ? null : 'Collection of new records starts with the first monthly update.' },
      by_dataset: latest.by_dataset, items: latest.items, updated_at: iso(ds.updated_at) });
  });

  app.get('/:key/records', async (c) => {
    const x = await one(c);
    if (!x) return c.json({ error: 'not_found' }, 404);
    try { const r = await listRecords(db, x.o.slug, c.req.query()); cache(c, 60); return c.json(r); } catch (e) { return fail(c, e); }
  });

  app.get('/:key/outputs/:output', async (c) => {
    const x = await one(c);
    if (!x) return c.json({ error: 'not_found' }, 404);
    if (!x.o.outputs.some((d) => d.id === c.req.param('output'))) return c.json({ error: 'not_found' }, 404);
    try { const r = await runOutput(db, x.o.slug, c.req.param('output'), c.req.query()); cache(c); return c.json(r); } catch (e) { return fail(c, e); }
  });
  return app;
}
