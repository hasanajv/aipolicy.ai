// Admin: the relationship review list (M5.1) and the canonical Register systems (M2.8). docs/INTELLIGENCE.md §9,
// docs/DEDUPLICATION.md §8.
//
// /admin/api/relationships (route capability sources:view / sources:edit; inside, a person sees a relationship only when
// BOTH records are in areas their role opens, and decides only with the edit right of both areas; advisors have no access)
//   GET  /                 the list: ?status=proposed|confirmed|rejected|all&origin=&relation=&basis=&risk=&type=&q=&gone=1&page=
//   GET  /summary          counts by origin, relation, basis, risk and status; the vocabulary
//   GET  /:key             one relationship: both records side by side, the evidence of each side, the decisions
//   POST /:key/decide      { decision: confirm|reject|reopen, reason }
//   POST /batch            { keys: [...], decision: confirm|reject, reason } — low-risk rule-based proposals only, at
//                          most publication.batch_max_low_risk, all or nothing
//   POST /                 a person proposes a relationship with its evidence (it waits for a confirmation like any other)
//   POST /rules/run        run the proposal rules now (administrators; the same as the daily job "relationships")
//
// /admin/api/register-systems (route capability hub:view / hub:edit)
//   GET  /                 canonical systems ?status=active|merged|dissolved|all&q=&page=
//   GET  /:id              one system: its entries exactly as published, the confirmed links joining them, its history;
//                          a merged id answers { moved_to }
//   POST /sync             recompute now from the confirmed links (administrators)
// Every decision is in rel_decisions and the activity log.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, isAdminRole, type AdminEnv, type Staff } from './auth.js';
import { AREA_KEYS, can, type Capability } from './permissions.js';
import { batchLimit } from './review.js';
import { RelError, AREA_OF_END, decide, decideBatch, detailOf, getRow, listRelationships, proposeByPerson, summaryOf } from '../modules/relationships/store.js';
import { runRelationshipRules } from '../modules/relationships/rules.js';
import { canonicalSystem, listCanonicalSystems, runCanonicalSync } from '../modules/relationships/canonical.js';

const areasOf = (s: Staff, kind: 'view' | 'edit') => AREA_KEYS.filter((a) => can(s.accountRole, `${a}:${kind}` as Capability)) as string[];
const fail = (c: any, e: unknown) => {
  if (e instanceof RelError) return c.json({ error: e.code, message: e.message !== e.code ? e.message : undefined, ...e.extra }, e.status);
  const code = (e as { code?: string }).code;
  if (code === 'person_required' || code === 'wrong_state') return c.json({ error: code, message: (e as Error).message }, code === 'person_required' ? 403 : 409);
  throw e;
};
const DECISION = { confirm: 'confirmed', reject: 'rejected', reopen: 'reopened' } as const;
const decideSchema = z.object({ decision: z.enum(['confirm', 'reject', 'reopen']), reason: z.string().trim().min(1).max(2000) });
const batchSchema = z.object({ keys: z.array(z.string().max(320)).min(1).max(100), decision: z.enum(['confirm', 'reject']), reason: z.string().trim().min(1).max(2000) });
const proposeSchema = z.object({
  relation: z.string().regex(/^[A-Z_]{2,40}$/), from_type: z.string().max(40), from_id: z.string().min(1).max(120), to_type: z.string().max(40), to_id: z.string().min(1).max(120), note: z.string().max(2000).nullish(),
  evidence: z.array(z.object({ what: z.string().min(1).max(1000), url: z.string().url().max(2000).nullish(), document_id: z.string().uuid().nullish(), claim_id: z.number().int().positive().nullish(),
    quotation: z.string().max(4000).nullish(), location: z.string().max(300).nullish() })).min(1).max(20),
});
const bad = (c: any, r: { error: z.ZodError }) => c.json({ error: 'invalid', issues: r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);

export function relationshipsAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();

  app.get('/', async (c) => c.json(await listRelationships(db, c.req.query(), areasOf(c.get('staff'), 'view'))));
  app.get('/summary', async (c) => c.json({ ...(await summaryOf(db, areasOf(c.get('staff'), 'view'))), batch_limit: await batchLimit(db) }));

  app.post('/rules/run', async (c) => {
    if (!isAdminRole(c.get('staff').role)) return c.json({ error: 'forbidden', message: 'Administrators only' }, 403);
    const r = await runRelationshipRules(db);
    await audit(deps, c.get('staff'), 'ran the relationship proposal rules', null, r);
    return c.json({ rules: r });
  });

  app.post('/batch', async (c) => {
    const b = batchSchema.safeParse(await readJson(c));
    if (!b.success) return bad(c, b);
    const s = c.get('staff');
    try {
      const r = await decideBatch(db, b.data.keys, DECISION[b.data.decision] as 'confirmed' | 'rejected', b.data.reason, { name: s.name, staffId: s.id }, await batchLimit(db), areasOf(s, 'edit'));
      await audit(deps, s, `decided relationships in a batch: ${DECISION[b.data.decision]}`, r.batch_id, { keys: b.data.keys, reason: b.data.reason });
      return c.json(r);
    } catch (e) { return fail(c, e); }
  });

  app.post('/', async (c) => {
    const b = proposeSchema.safeParse(await readJson(c));
    if (!b.success) return bad(c, b);
    const s = c.get('staff');
    try {
      const r = await proposeByPerson(db, b.data, { name: s.name, staffId: s.id }, areasOf(s, 'edit'));
      await audit(deps, s, 'proposed a relationship', r.key, { relation: b.data.relation, from: `${b.data.from_type}:${b.data.from_id}`, to: `${b.data.to_type}:${b.data.to_id}` });
      return c.json(r, 201);
    } catch (e) { return fail(c, e); }
  });

  app.get('/:key', async (c) => {
    const r = await detailOf(db, c.req.param('key'), areasOf(c.get('staff'), 'view'));
    return r ? c.json(r) : c.json({ error: 'not_found' }, 404);
  });

  app.post('/:key/decide', async (c) => {
    const b = decideSchema.safeParse(await readJson(c));
    if (!b.success) return bad(c, b);
    const s = c.get('staff'), key = c.req.param('key');
    const row = await getRow(db, key);
    const view = areasOf(s, 'view'), edit = areasOf(s, 'edit');
    if (!row || !view.includes(AREA_OF_END[row.from_type] ?? 'admin') || !view.includes(AREA_OF_END[row.to_type] ?? 'admin')) return c.json({ error: 'not_found' }, 404);
    if (!edit.includes(AREA_OF_END[row.from_type]!) || !edit.includes(AREA_OF_END[row.to_type]!)) return c.json({ error: 'forbidden', message: 'Deciding needs the edit right of both records’ areas.' }, 403);
    try {
      const r = await decide(db, key, DECISION[b.data.decision], b.data.reason, { name: s.name, staffId: s.id });
      await audit(deps, s, `decided a relationship: ${DECISION[b.data.decision]}`, key, { relation: row.relation, from: `${row.from_type}:${row.from_id}`, to: `${row.to_type}:${row.to_id}`, reason: b.data.reason });
      return c.json(r);
    } catch (e) { return fail(c, e); }
  });

  return app;
}

export function registerSystemsAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  app.get('/', async (c) => c.json(await listCanonicalSystems(db, c.req.query())));
  app.post('/sync', async (c) => {
    if (!isAdminRole(c.get('staff').role)) return c.json({ error: 'forbidden', message: 'Administrators only' }, 403);
    const r = await runCanonicalSync(db, c.get('staff').name);
    await audit(deps, c.get('staff'), 'recomputed the canonical Register systems', null, r);
    return c.json(r);
  });
  app.get('/:id', async (c) => {
    const r = await canonicalSystem(db, c.req.param('id'));
    return r ? c.json(r) : c.json({ error: 'not_found' }, 404);
  });
  return app;
}
