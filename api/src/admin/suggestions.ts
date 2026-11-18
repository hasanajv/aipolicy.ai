// Admin: suggested sources (M4.10; docs/SOURCE-REGISTRY.md §10). Mounted at /admin/api/sources/suggestions behind the
// 'sources' area (routes.ts). Reading and adding a suggestion by hand: the sources area (admins, analysts, editors).
// Decisions — the trust step, automation class C — are for administrators only (checked here): accept (a registry row,
// switched off until a person switches it on), reject (with a reason), merge with an existing source.
//
//   GET  /               list   ?status=pending|accepted|rejected|merged&country=&method=&kind=&dataset=&official=&free=&q=&page=
//   GET  /meta           methods, kinds, catalogues, settings
//   GET  /:id            one suggestion, its evidence and the merge candidates
//   POST /               add a suggestion by hand { url, name?, country?, category?, datasets?, note? }
//   POST /:id/accept     { name?, category?, country?, datasets?, connector?, note? }
//   POST /:id/reject     { note }
//   POST /:id/merge      { source_id, fill_empty?, note? }
//   POST /run            run the offline discovery steps now (legacy streams, document links); probes and catalogues run with the daily job
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { AREAS, audit, isAdminRole, type AdminEnv } from './auth.js';
import { METHODS, KINDS, listSuggestions, getSuggestion, recordSuggestion, acceptSuggestion, rejectSuggestion, mergeSuggestion, SuggestionError, type SuggestionQuery } from '../modules/discovery/suggestions.js';
import { SourceError } from '../modules/sources/registry.js';
import { CATEGORIES, CONNECTORS, SOURCE_DATASETS } from '../modules/sources/vocab.js';
import { runDiscovery, discoverySettings } from '../modules/discovery/run.js';
import { CATALOGUE_QUERIES } from '../modules/discovery/rules.js';

export function suggestionsAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const areas = AREAS as unknown as Record<string, readonly string[]>;
  const adminOnly = (c: any) => (isAdminRole(c.get('staff').accountRole) ? null : c.json({ error: 'not_allowed', message: 'Only an administrator decides on a suggested source.' }, 403));
  const fail = (c: any, e: unknown) => {
    if (e instanceof SuggestionError || e instanceof SourceError) return c.json({ error: e.code, message: e.message !== e.code ? e.message : undefined }, e.status);
    throw e;
  };
  const id = (c: any) => { const n = Number(c.req.param('id')); return Number.isInteger(n) && n > 0 ? n : null; };
  const datasets = z.array(z.enum(SOURCE_DATASETS)).max(12);

  app.get('/', async (c) => c.json({ ...(await listSuggestions(db, c.req.query() as SuggestionQuery)), can_decide: isAdminRole(c.get('staff').accountRole) }));
  app.get('/meta', async (c) => {
    const s = await discoverySettings(db);
    return c.json({ methods: METHODS, kinds: KINDS, categories: CATEGORIES, connectors: CONNECTORS, datasets: SOURCE_DATASETS, catalogues: s.catalogues, catalogue_queries: CATALOGUE_QUERIES,
      settings: { network: s.network, probe_limit: s.probe_limit, probe_every_days: s.probe_every_days, catalogues_every_days: s.catalogues_every_days }, can_decide: isAdminRole(c.get('staff').accountRole) });
  });
  app.post('/run', async (c) => {
    const no = adminOnly(c); if (no) return no;
    const r = await runDiscovery(db, { network: false, by: c.get('staff').name });
    await audit(deps, c.get('staff'), 'ran the offline source discovery steps', null, r);
    return c.json(r);
  });
  app.get('/:id', async (c) => {
    const n = id(c); if (!n) return c.json({ error: 'not_found' }, 404);
    const r = await getSuggestion(db, n);
    return r ? c.json({ ...r, can_decide: isAdminRole(c.get('staff').accountRole) }) : c.json({ error: 'not_found' }, 404);
  });
  app.post('/', async (c) => {
    const b = z.object({ url: z.string().trim().url().max(2000), name: z.string().trim().max(300).optional(), country: z.string().trim().toUpperCase().regex(/^([A-Z]{2}|EU|INT)$/).optional(),
      category: z.enum(Object.keys(CATEGORIES) as [string, ...string[]]).optional(), datasets: datasets.optional(), note: z.string().trim().max(500).optional() }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const r = await recordSuggestion(db, { url: b.data.url, name: b.data.name ?? null, country: b.data.country ?? null, category: b.data.category ?? null, datasets: b.data.datasets ?? [],
      method: 'manual', rule: 'person', evidence: { found_on: null, text: b.data.name ?? null, detail: `added by ${c.get('staff').name}${b.data.note ? `: ${b.data.note}` : ''}` } });
    if ('skipped' in r) return c.json({ error: r.skipped, source_id: r.source_id, message: r.skipped === 'already_registered' ? 'This address is already in the source registry.' : 'Not a public http(s) address.' }, r.skipped === 'already_registered' ? 409 : 400);
    await audit(deps, c.get('staff'), 'suggested a source by hand', b.data.url, { id: r.id });
    return c.json(r, r.created ? 201 : 200);
  });
  app.post('/:id/accept', async (c) => {
    const no = adminOnly(c); if (no) return no;
    const n = id(c); if (!n) return c.json({ error: 'not_found' }, 404);
    const b = z.object({ name: z.string().trim().min(2).max(300).optional(), category: z.enum(Object.keys(CATEGORIES) as [string, ...string[]]).optional(),
      country: z.string().trim().toUpperCase().regex(/^([A-Z]{2}|EU|INT)$/).nullable().optional(), datasets: datasets.optional(),
      connector: z.enum(Object.keys(CONNECTORS) as [string, ...string[]]).optional(), note: z.string().trim().max(500).optional() }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    try {
      const r = await acceptSuggestion(db, n, c.get('staff'), areas, b.data);
      await audit(deps, c.get('staff'), 'accepted a suggested source (registered, switched off)', String(n), { source: r.source_id });
      return c.json(r);
    } catch (e) { return fail(c, e); }
  });
  app.post('/:id/reject', async (c) => {
    const no = adminOnly(c); if (no) return no;
    const n = id(c); if (!n) return c.json({ error: 'not_found' }, 404);
    const b = z.object({ note: z.string().trim().min(3).max(500) }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'reason_required' }, 400);
    try {
      const r = await rejectSuggestion(db, n, c.get('staff'), b.data.note);
      await audit(deps, c.get('staff'), 'rejected a suggested source', String(n), { note: b.data.note });
      return c.json(r);
    } catch (e) { return fail(c, e); }
  });
  app.post('/:id/merge', async (c) => {
    const no = adminOnly(c); if (no) return no;
    const n = id(c); if (!n) return c.json({ error: 'not_found' }, 404);
    const b = z.object({ source_id: z.string().trim().min(1).max(200), fill_empty: z.boolean().optional(), note: z.string().trim().max(500).optional() }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    try {
      const r = await mergeSuggestion(db, n, b.data.source_id, c.get('staff'), areas, { fill_empty: b.data.fill_empty, note: b.data.note ?? null });
      await audit(deps, c.get('staff'), 'merged a suggested source into an existing source', String(n), { source: r.source_id, filled: r.filled });
      return c.json(r);
    } catch (e) { return fail(c, e); }
  });
  return app;
}
