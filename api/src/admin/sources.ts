// Admin: the central source registry (M1.5 read side, M1.6 write side). Mounted at /admin/api/sources behind the
// 'sources' area (admin, analyst, editor; routes.ts). Editing a source is further limited, server-side, to the roles
// of the datasets it feeds (modules/sources/registry.ts canEdit): News → editors, Law & Standards and the Register →
// editors, Incident Map → analysts; admins everything. Every write is in the activity log.
//
//   GET  /                list, search, filters (dataset, country, category, access, origin, connector, enabled, tier, trusted, health)
//   GET  /meta            vocabularies, the authority scale and its mapping from the existing scales, each dataset's status
//   GET  /:id             one source: fields, which ones are editable, history (registry changes, tests, collector events)
//   POST /                add a source
//   PUT  /:id             edit
//   POST /:id/enable      switch automatic collection on or off  { enabled, reason? }
//   POST /:id/test        test connectivity through the SSRF-safe HTTP helper (robots.txt respected; nothing stored but the result)
//   POST /sync            run the sync now (same as the worker job "sources-sync")
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { AREAS, audit, type AdminEnv } from './auth.js';
import { politeGet, robotsAllowed, publicHttpUrl } from '../news/web.js';
import { ACCESS, CATEGORIES, COLLECTION, CONNECTORS, RAW_STORAGE, SOURCE_DATASETS, TIERS, collectable } from '../modules/sources/vocab.js';
import { COLLECT_SOURCE } from '../jobs/collect.js';
import { configurableMethods, connectorFor, loadSource, refusal } from '../modules/connectors/registry.js';
import { SourceError, canEdit, createSchema, createSource, editSchema, editSource, getSource, listSources, recordAttempt, setEnabled, type ListQuery } from '../modules/sources/registry.js';
import { runSourcesSync } from '../jobs/sources-sync.js';

/** The four existing scales and how they map onto the platform's authority tier (docs/SOURCE-REGISTRY.md §4). */
export const SCALE_MAPPING = [
  { scale: 'news_sources.tier', values: '1 primary/official or wire · 2 established newsroom · 3 specialist or discovery', mapping: 'not used for the tier (it ranks news); the category decides: official → 1, wire and established media → 3, specialist, company, search → 4', kept: 'unchanged, drives news ranking' },
  { scale: 'news_sources.grade (Hub)', values: 'A official primary · B intergovernmental/standards · C/D secondary · E other', mapping: 'A → 1, B → 2, C and D → 3, E → 4', kept: 'unchanged' },
  { scale: 'algo_sources.kind (Register)', values: 'official_register, official_survey, oversight_compendium, research_compilation, academic_repository, non_official_open_database, commercial_ai_category', mapping: 'official register and survey → 1; oversight compendium → 2 until a person confirms; research and academic, non-official open database → 3; commercial → 4', kept: 'unchanged, shown on the Register pages' },
  { scale: 'im_cases.evidence_grade (Incident Map)', values: 'A, B, C', mapping: 'not mapped: it grades the evidence base of a case, not a source', kept: 'unchanged, the public grade of a case' },
];

export function sourcesAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const areas = AREAS as unknown as Record<string, readonly string[]>;
  const fail = (c: any, e: unknown) => {
    if (e instanceof SourceError) return c.json({ error: e.code, message: e.message !== e.code ? e.message : undefined }, e.status);
    throw e;
  };
  const invalid = (c: any, issues: z.ZodIssue[]) => c.json({ error: 'invalid', issues: issues.map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);

  app.get('/', async (c) => {
    const r = await listSources(db, c.req.query() as ListQuery);
    const role = c.get('staff').role;
    return c.json({ ...r, items: r.items.map((s: any) => ({ ...s, can_edit: canEdit(role, s.datasets, areas) })) });
  });

  app.get('/meta', async (c) => c.json({
    categories: CATEGORIES, connectors: CONNECTORS, access: ACCESS, tiers: TIERS, collection: COLLECTION, datasets: SOURCE_DATASETS, scale_mapping: SCALE_MAPPING,
    raw_storage: RAW_STORAGE, configurable_connectors: configurableMethods(),
    can_add: SOURCE_DATASETS.filter((d) => canEdit(c.get('staff').role, [d], areas)),
    // Each dataset's actual status and listing, from the dataset registry, so that the Sources screen labels a dataset
    // "planned" or "not listed publicly" as it really is (never a fixed label).
    dataset_status: Object.fromEntries((await db.query<{ id: string; kind: string; status: string; public: boolean }>(`SELECT id, kind, status, public FROM ds_datasets`)).rows
      .map((r) => [r.id, { kind: r.kind, status: r.status, public: r.public }])),
  }));

  app.post('/sync', async (c) => {
    const r = await runSourcesSync(db, c.get('staff').name);
    await audit(deps, c.get('staff'), 'synchronised the source registry', null, { ...r.stats, total: r.total });
    return c.json(r);
  });

  app.get('/:id', async (c) => {
    const r = await getSource(db, c.req.param('id'));
    if (!r) return c.json({ error: 'not_found' }, 404);
    return c.json({ ...r, can_edit: canEdit(c.get('staff').role, r.source.datasets, areas) });
  });

  app.post('/', async (c) => {
    const b = createSchema.safeParse(await readJson(c));
    if (!b.success) return invalid(c, b.error.issues);
    try {
      const r = await createSource(db, b.data, c.get('staff'), areas);
      await audit(deps, c.get('staff'), 'added a source to the source registry', b.data.name, { id: r.id, origin: r.origin, datasets: b.data.datasets, access: b.data.access ?? 'public' });
      return c.json(r, 201);
    } catch (e) { return fail(c, e); }
  });

  app.put('/:id', async (c) => {
    const b = editSchema.safeParse(await readJson(c));
    if (!b.success) return invalid(c, b.error.issues);
    try {
      const changes = await editSource(db, c.req.param('id'), b.data, c.get('staff'), areas);
      if (Object.keys(changes).length) await audit(deps, c.get('staff'), 'edited a source in the source registry', c.req.param('id'), { fields: Object.keys(changes) });
      return c.json({ ok: true, changes });
    } catch (e) { return fail(c, e); }
  });

  app.post('/:id/enable', async (c) => {
    const b = z.object({ enabled: z.boolean(), reason: z.string().trim().max(500).optional() }).strict().safeParse(await readJson(c));
    if (!b.success) return invalid(c, b.error.issues);
    try {
      const r = await setEnabled(db, c.req.param('id'), b.data.enabled, c.get('staff'), areas, b.data.reason ?? null);
      if (r.changed) await audit(deps, c.get('staff'), b.data.enabled ? 'switched on a source in the source registry' : 'switched off a source in the source registry', c.req.param('id'), b.data.reason ? { reason: b.data.reason } : undefined);
      return c.json({ ok: true, ...r });
    } catch (e) { return fail(c, e); }
  });

  // "Collect now" (M4.3): queues one collection through the source's connector (never run in the web request). The
  // connector stores what it retrieved as documents (M4.4); it writes no dataset record. Free public sources only.
  app.post('/:id/collect', async (c) => {
    const s = await loadSource(db, c.req.param('id'));
    if (!s) return c.json({ error: 'not_found' }, 404);
    if (!canEdit(c.get('staff').role, s.datasets, areas)) return c.json({ error: 'not_allowed' }, 403);
    const why = refusal(s);
    if (why) return c.json({ error: 'not_collectable', message: why }, 400);
    const con = connectorFor(s);
    if (!con) return c.json({ error: 'no_connector', message: `No connector collects "${s.connector}" sources.` }, 400);
    const job = await COLLECT_SOURCE.enqueue(db, { source_id: s.id, actor: c.get('staff').name }, { requestedBy: c.get('staff').name, sourceRegistryId: s.id });
    await audit(deps, c.get('staff'), 'queued a collection of a source', s.id, { job: job.id, connector: con.id });
    return c.json({ queued: job.created, job_id: job.id, status: job.status, connector: { id: con.id, label: con.label, family: con.family } });
  });

  // One polite request (robots.txt first) to the source's main address, through the SSRF-safe helper: public
  // addresses only, every redirect checked, size cap, timeout. The body is not stored; only status, type, size, time.
  app.post('/:id/test', async (c) => {
    const s = (await db.query<any>(`SELECT id, name, datasets, access, feed_url, api_url, data_url, website, connector FROM src_sources WHERE id = $1`, [c.req.param('id')])).rows[0];
    if (!s) return c.json({ error: 'not_found' }, 404);
    if (!canEdit(c.get('staff').role, s.datasets, areas)) return c.json({ error: 'not_allowed' }, 403);
    if (!collectable(s.access) && ['not_collected_paid', 'not_collected_login', 'not_collected_robots', 'not_collected_terms'].includes(s.access)) {
      return c.json({ error: 'not_collectable', message: 'This source may not be fetched automatically; the test is not run.' }, 400);
    }
    // A search API is tested at its website (a query needs the collector's parameters).
    const target = s.connector === 'search_api' ? s.website : s.feed_url ?? s.api_url ?? s.data_url ?? s.website;
    if (!target || !publicHttpUrl(target)) return c.json({ error: 'no_address' }, 400);
    const fetcher = deps.newsFetcher ?? fetch;
    const started = Date.now();
    let result: { ok: boolean; http_status: number | null; error_class: string | null; message: string | null; content_type: string | null; bytes: number | null; robots: 'allowed' | 'disallowed' };
    if (!(await robotsAllowed(target, fetcher))) {
      result = { ok: false, http_status: null, error_class: 'robots', message: 'robots.txt does not allow this address', content_type: null, bytes: null, robots: 'disallowed' };
    } else {
      try {
        const { res, body, tooLarge } = await politeGet(target, fetcher, 'application/rss+xml, application/atom+xml, application/json, text/csv, text/html;q=0.9, */*;q=0.5');
        const ok = res.ok && !tooLarge;
        result = { ok, http_status: res.status, error_class: ok ? null : tooLarge ? 'too_large' : res.status >= 500 ? 'http_5xx' : 'http_4xx',
          message: tooLarge ? 'larger than the size limit' : null, content_type: res.headers.get('content-type'), bytes: tooLarge ? null : Buffer.byteLength(body), robots: 'allowed' };
      } catch (e) {
        const msg = (e as Error).message;
        result = { ok: false, http_status: null, error_class: /refused/.test(msg) ? 'refused' : /timeout|aborted/i.test(msg) ? 'timeout' : 'network', message: msg.slice(0, 300), content_type: null, bytes: null, robots: 'allowed' };
      }
    }
    const ms = Date.now() - started;
    await recordAttempt(db, { source_id: s.id, kind: 'test', ok: result.ok, url: target, http_status: result.http_status, error_class: result.error_class, message: result.message,
      content_type: result.content_type, bytes: result.bytes, ms, actor: c.get('staff').name });
    await audit(deps, c.get('staff'), 'tested the connectivity of a source', s.id, { ok: result.ok, http_status: result.http_status });
    return c.json({ ...result, url: target, ms });
  });

  return app;
}
