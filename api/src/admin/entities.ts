// Admin: canonical entities (M1.7) and documents, passages and claims (M1.8). Mounted at /admin/api/entities and
// /admin/api/evidence behind the evidence-core area 'sources' (admin, analyst, editor; advisors have no access — the
// firewall). Every change is in the entity history (ent_changes) and in the activity log. No public API (Phase 5).
//
//   GET    /entities                    search (name, alias, id, identifier; trigram where pg_trgm exists), filters type/country/status/origin
//   GET    /entities/meta               vocabularies
//   GET    /entities/review             duplicate-review queue (state, type, country, method)
//   POST   /entities/review/:id         decide: merge (with confirm and the entity kept) | distinct | defer | reopen
//   POST   /entities/sync               run the sync now (same as the worker job "entities-sync")
//   POST   /entities/merges/:id/undo    undo a merge exactly
//   GET    /entities/:id                detail: names, identifiers, the records that name it, children, merges, review items, history
//   PUT    /entities/:id                edit name, type, country, status, parent, notes
//   POST   /entities/:id/aliases        add a name          DELETE /entities/:id/aliases/:aliasId
//   POST   /entities/:id/identifiers    add an identifier   DELETE /entities/:id/identifiers?scheme=&value=
//   POST   /entities/:id/merge          merge this entity into another { into, reason, confirm: true }
//   POST   /entities/:id/split          move chosen names and records to a new entity { name, alias_ids, mention_ids, reason, confirm: true }
//
//   GET    /evidence                    summary (counts, last sync)
//   GET    /evidence/documents          list            GET /evidence/documents/:id   detail (versions, passages, claims)
//   GET    /evidence/claims             list by subject, method, support, review, origin
//   GET    /evidence/passages/:id       a passage with its surrounding stored text
//   POST   /evidence/sync               run the sync now (same as the worker job "evidence-sync")
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { ALIAS_KINDS, CONFIDENCE, MATCH, ROLES, STATUSES, TYPES } from '../modules/entities/vocab.js';
import { EntityError, addAlias, addIdentifier, aliasSchema, decideReview, decisionSchema, editEntity, editSchema, getEntity, identifierSchema, listEntities, listReview,
  mergeEntities, mergeSchema, removeAlias, removeIdentifier, splitEntity, splitSchema, undoMerge, type ListQuery } from '../modules/entities/store.js';
import { evidenceSummary, getDocument, listClaims, listDocuments, passageContext } from '../modules/evidence/store.js';
import { COLLECTION, DIMENSIONS, METHODS, RETRIEVAL_STATE } from '../modules/evidence/vocab.js';
import { runEntitiesSync } from '../jobs/entities-sync.js';
import { runEvidenceSync } from '../jobs/evidence-sync.js';
import { storageReport } from '../modules/documents/store.js';
import { submitDocument, NotCollectableError } from '../modules/connectors/registry.js';
import { HttpError, publicHttpUrl } from '../core/http.js';

const fail = (c: any, e: unknown) => {
  if (e instanceof EntityError) return c.json({ error: e.code, message: e.message !== e.code ? e.message : undefined }, e.status);
  throw e;
};
const invalid = (c: any, issues: z.ZodIssue[]) => c.json({ error: 'invalid', issues: issues.map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
const why = z.object({ reason: z.string().trim().min(3).max(1000) }).strict();

export function entitiesAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();

  app.get('/', async (c) => c.json(await listEntities(db, c.req.query() as ListQuery)));
  app.get('/meta', (c) => c.json({ types: TYPES, statuses: STATUSES, confidence: CONFIDENCE, alias_kinds: ALIAS_KINDS, match: MATCH, roles: ROLES }));
  app.get('/review', async (c) => c.json(await listReview(db, c.req.query())));

  app.post('/review/:id', async (c) => {
    const b = decisionSchema.safeParse(await readJson(c));
    if (!b.success) return invalid(c, b.error.issues);
    try {
      const r = await decideReview(db, Number(c.req.param('id')), b.data, c.get('staff'));
      await audit(deps, c.get('staff'), b.data.decision === 'merge' ? 'merged two entities (duplicate review)' : `decided a duplicate-review item: ${b.data.decision}`, c.req.param('id'),
        { decision: b.data.decision, keep: b.data.keep ?? null, reason: b.data.reason });
      return c.json(r);
    } catch (e) { return fail(c, e); }
  });

  app.post('/sync', async (c) => {
    const r = await runEntitiesSync(db, c.get('staff').name);
    await audit(deps, c.get('staff'), 'synchronised the canonical entities', null, { created: r.stats.entities_created, candidates: r.stats.candidates_created });
    return c.json(r);
  });

  app.post('/merges/:id/undo', async (c) => {
    const b = why.safeParse(await readJson(c));
    if (!b.success) return invalid(c, b.error.issues);
    try {
      const r = await undoMerge(db, Number(c.req.param('id')), b.data.reason, c.get('staff'));
      await audit(deps, c.get('staff'), 'undid an entity merge', c.req.param('id'), { reason: b.data.reason });
      return c.json(r);
    } catch (e) { return fail(c, e); }
  });

  app.get('/:id', async (c) => {
    const r = await getEntity(db, c.req.param('id'), Number(c.req.query('mentions_page')) || 1);
    return r ? c.json(r) : c.json({ error: 'not_found' }, 404);
  });

  app.put('/:id', async (c) => {
    const b = editSchema.safeParse(await readJson(c));
    if (!b.success) return invalid(c, b.error.issues);
    try {
      const changes = await editEntity(db, c.req.param('id'), b.data, c.get('staff'));
      if (Object.keys(changes).length) await audit(deps, c.get('staff'), 'edited an entity', c.req.param('id'), { fields: Object.keys(changes) });
      return c.json({ ok: true, changes });
    } catch (e) { return fail(c, e); }
  });

  app.post('/:id/aliases', async (c) => {
    const b = aliasSchema.safeParse(await readJson(c));
    if (!b.success) return invalid(c, b.error.issues);
    try {
      const r = await addAlias(db, c.req.param('id'), b.data, c.get('staff'));
      await audit(deps, c.get('staff'), 'added a name to an entity', c.req.param('id'), { alias: b.data.alias, kind: b.data.kind });
      return c.json(r, 201);
    } catch (e) { return fail(c, e); }
  });
  app.delete('/:id/aliases/:aliasId', async (c) => {
    try {
      await removeAlias(db, c.req.param('id'), Number(c.req.param('aliasId')), c.get('staff'), c.req.query('reason') ?? null);
      await audit(deps, c.get('staff'), 'removed a name from an entity', c.req.param('id'), { alias_id: Number(c.req.param('aliasId')) });
      return c.json({ ok: true });
    } catch (e) { return fail(c, e); }
  });

  app.post('/:id/identifiers', async (c) => {
    const b = identifierSchema.safeParse(await readJson(c));
    if (!b.success) return invalid(c, b.error.issues);
    try {
      await addIdentifier(db, c.req.param('id'), b.data, c.get('staff'));
      await audit(deps, c.get('staff'), 'added an identifier to an entity', c.req.param('id'), { scheme: b.data.scheme, value: b.data.value });
      return c.json({ ok: true }, 201);
    } catch (e) { return fail(c, e); }
  });
  app.delete('/:id/identifiers', async (c) => {
    const scheme = c.req.query('scheme') ?? '', value = c.req.query('value') ?? '';
    try {
      await removeIdentifier(db, c.req.param('id'), scheme, value, c.get('staff'), c.req.query('reason') ?? null);
      await audit(deps, c.get('staff'), 'removed an identifier from an entity', c.req.param('id'), { scheme, value });
      return c.json({ ok: true });
    } catch (e) { return fail(c, e); }
  });

  app.post('/:id/merge', async (c) => {
    const b = mergeSchema.safeParse(await readJson(c));
    if (!b.success) return invalid(c, b.error.issues);
    try {
      const r = await mergeEntities(db, c.req.param('id'), b.data.into, b.data.reason, c.get('staff'), b.data.candidate_id);
      await audit(deps, c.get('staff'), 'merged two entities', c.req.param('id'), { into: b.data.into, reason: b.data.reason, ...r.moved });
      return c.json(r);
    } catch (e) { return fail(c, e); }
  });

  app.post('/:id/split', async (c) => {
    const b = splitSchema.safeParse(await readJson(c));
    if (!b.success) return invalid(c, b.error.issues);
    try {
      const r = await splitEntity(db, c.req.param('id'), b.data, c.get('staff'));
      await audit(deps, c.get('staff'), 'split an entity', c.req.param('id'), { new_id: r.id, aliases: b.data.alias_ids.length, mentions: b.data.mention_ids.length, reason: b.data.reason });
      return c.json(r, 201);
    } catch (e) { return fail(c, e); }
  });

  return app;
}

const submitSchema = z.object({ url: z.string().url().max(2000), source_id: z.string().max(200).nullable().optional() }).strict();

export function evidenceAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  app.get('/', async (c) => c.json({ ...(await evidenceSummary(db)), vocab: { methods: METHODS, collection: COLLECTION, retrieval_state: RETRIEVAL_STATE, dimensions: DIMENSIONS } }));
  app.get('/documents', async (c) => c.json(await listDocuments(db, c.req.query())));
  app.get('/documents/:id', async (c) => {
    const r = await getDocument(db, c.req.param('id'));
    return r ? c.json(r) : c.json({ error: 'not_found' }, 404);
  });
  app.get('/claims', async (c) => c.json(await listClaims(db, c.req.query())));
  app.get('/passages/:id', async (c) => {
    const r = await passageContext(db, Number(c.req.param('id')) || 0);
    return r ? c.json(r) : c.json({ error: 'not_found' }, 404);
  });
  // M4.4: what the raw document storage holds (content-addressed copies, metadata-only versions, disk use per sub-root).
  app.get('/storage', async (c) => c.json(await storageReport(db)));
  // Manual submission (connector "manual"): one address read once through the shared client and stored as a document.
  app.post('/submit', async (c) => {
    const p = submitSchema.safeParse(await readJson(c));
    if (!p.success || !publicHttpUrl(p.data.url)) return c.json({ error: 'invalid', message: 'A public http(s) address is needed.' }, 400);
    try {
      const r = await submitDocument(db, { url: p.data.url, sourceId: p.data.source_id ?? null, actor: c.get('staff').name, fetcher: deps.newsFetcher });
      await audit(deps, c.get('staff'), 'submitted a document by hand', r.document_id, { url: p.data.url, changed: r.changed, storage: r.storage });
      return c.json(r);
    } catch (e) {
      if (e instanceof NotCollectableError) return c.json({ error: 'not_collectable', message: e.message }, 400);
      const status = (e as { status?: number }).status ?? (e instanceof HttpError ? e.status : null);
      return c.json({ error: 'retrieval_failed', message: (e as Error).message.slice(0, 300), http_status: status ?? null }, 502);
    }
  });
  app.post('/sync', async (c) => {
    const r = await runEvidenceSync(db, c.get('staff').name);
    await audit(deps, c.get('staff'), 'synchronised documents, passages and claims', null, { created: r.stats.claims_created, superseded: r.stats.claims_superseded });
    return c.json(r);
  });
  return app;
}
