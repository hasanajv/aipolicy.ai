// Admin: duplicate review across every dataset and the canonical entities (M4.9; docs/DEDUPLICATION.md). Mounted at
// /admin/api/duplicates behind the evidence-core area 'sources'; inside, a person sees the pairs of the datasets whose
// admin area their role opens (Law & Standards and the Register: hub; Incident Map: incidents; observatories:
// observatories; entities: sources) and decides only where they hold that area's edit capability. Every decision is
// in dd_decisions and the activity log.
//
//   GET  /                  pairs ?dataset=&state=open|deferred|same|different|related|superseded|all&band=&q=&page=
//   GET  /summary           counts per dataset, state and band; the last run
//   GET  /:key              side-by-side comparison (key rec-<id> or ent-<id>)
//   POST /:key/decide       { decision: same|different|related|defer|reopen, keep?, fields?: {field: left|right}, reason, confirm? }
//   POST /run               run the engine now (administrators; the same as the daily job "dedup")
//
// This file also registers the merge of the two legacy datasets with the engine, through their own write functions:
// Law & Standards (intel/records.ts updateRecord + mergeRecords: versions, redirect by merged_into) and the Incident Map
// (incidents/store.ts: fields, sources, history, versions, public change list; the losing case unpublished and/or
// rejected with merged_into, which the public API answers with 301).
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, isAdminRole, type AdminEnv, type Staff } from './auth.js';
import { can, type Capability } from './permissions.js';
import { DedupError, comparePair, datasetsVisible, decidePair, decisionSchema, listPairs, registerMergeHandler, summaryOf, areaOfDataset, parseKey } from '../modules/dedup/decide.js';
import { runDedup } from '../modules/dedup/engine.js';
import { urlKey } from '../modules/dedup/normalise.js';
import { mergeRecords, updateRecord } from '../intel/records.js';
import { addChange, addHistory, diffFields, loadCase, moveCase, replaceSources, setFields, sourceContent } from '../incidents/store.js';

// ------------------------------------------------------------------ merges of the legacy datasets

registerMergeHandler('intel_records', (db, x) => db.transaction(async (tx) => {
  const why = `Merged with duplicate record ${x.drop.id}: ${x.reason}`;
  let changed: unknown = [];
  if (x.fields.length) changed = await updateRecord(tx, x.keep.id, Object.fromEntries(x.fields.map((f) => [f, x.drop[f] ?? null])), { actor: x.actor.name, reason: why, editor: true });
  await mergeRecords(tx, x.keep.id, x.drop.id, x.actor.name, x.reason);
  return { fields_copied: x.fields, record_changes: Array.isArray(changed) ? changed.length : 0, losing_record: 'archived, merged_into set (the public API answers 301)' };
}));

registerMergeHandler('im_cases', (db, x) => db.transaction(async (tx) => {
  const keep = await loadCase(tx, x.keep.id), drop = await loadCase(tx, x.drop.id);
  if (!keep || !drop) throw new DedupError('record_gone', 409);
  const values = Object.fromEntries(x.fields.map((f) => [f, drop[f] ?? null]));
  const diff = diffFields(keep, values);
  // The losing case's sources that the kept case does not cite yet (same address once normalised) are added after its own.
  const have = new Set(keep.sources.map((s: any) => urlKey(s.url) ?? s.url));
  const extra = drop.sources.filter((s: any) => !have.has(urlKey(s.url) ?? s.url));
  if (diff.length) {
    await tx.query(`UPDATE im_cases SET edited_fields = (SELECT array_agg(DISTINCT f) FROM unnest(coalesce(edited_fields, '{}') || $2::text[]) f), edited_at = now(), edited_by = $3, updated_at = now() WHERE id = $1`,
      [keep.id, diff.map((d) => d.field), x.actor.name]);
    await setFields(tx, keep.id, Object.fromEntries(diff.map((d) => [d.field, d.to])));
  }
  if (extra.length) await replaceSources(tx, keep.id, [...keep.sources.map((s: any) => ({ ...sourceContent(s), retrieved_at: s.retrieved_at })), ...extra.map((s: any) => ({ ...sourceContent(s), retrieved_at: s.retrieved_at }))]);
  const fields = [...diff, ...(extra.length ? [{ field: 'sources', from: keep.sources.map((s: any) => s.url), to: [...keep.sources, ...extra].map((s: any) => s.url) }] : [])];
  await addHistory(tx, keep.id, x.actor.name, 'merged_duplicate', fields, `Merged with duplicate case ${drop.id}: ${x.reason}`);
  if (keep.state === 'published' && fields.length) await addChange(tx, keep.id, 'updated', 'Combined with a duplicate entry of the same incident.', x.actor.name);
  // The losing case: off the public site if it was public, then rejected, with its redirect.
  const why = `Merged into ${keep.id} (the same incident): ${x.reason}`;
  const moves: string[] = [];
  if (drop.state === 'published') { await moveCase(tx, drop.id, 'unpublished', { by: x.actor.name, reason: why }); moves.push('unpublished'); }
  if (drop.state !== 'rejected') { await moveCase(tx, drop.id, 'rejected', { by: x.actor.name, reason: why }); moves.push('rejected'); }
  await tx.query(`UPDATE im_cases SET merged_into = $2, updated_at = now() WHERE id = $1`, [drop.id, keep.id]);
  await addHistory(tx, drop.id, x.actor.name, 'merged_into', [{ field: 'merged_into', from: null, to: keep.id }], why);
  return { fields_copied: diff.map((d) => d.field), sources_added: extra.length, losing_case: moves, redirect: `${drop.id} → ${keep.id}` };
}));

// ------------------------------------------------------------------ routes

const fail = (c: any, e: unknown) => {
  if (e instanceof DedupError) return c.json({ error: e.code, message: e.message !== e.code ? e.message : undefined, ...e.extra }, e.status);
  const code = (e as { code?: string }).code;
  if (code === 'not_found' || code === 'invalid') return c.json({ error: code, message: (e as Error).message }, code === 'not_found' ? 404 : 400);
  throw e;
};
const canArea = (s: Staff, area: string, kind: 'view' | 'edit') => can(s.accountRole, `${area}:${kind}` as Capability);

export function dedupAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const visible = (s: Staff) => datasetsVisible(db, (a) => canArea(s, a, 'view'));

  app.get('/', async (c) => {
    const v = await visible(c.get('staff'));
    return c.json({ ...(await listPairs(db, c.req.query(), v)), datasets: v });
  });
  app.get('/summary', async (c) => c.json(await summaryOf(db, await visible(c.get('staff')))));

  app.post('/run', async (c) => {
    if (!isAdminRole(c.get('staff').role)) return c.json({ error: 'forbidden', message: 'Administrators only' }, 403);
    const r = await runDedup(db, { by: c.get('staff').name });
    await audit(deps, c.get('staff'), 'ran the deduplication engine', String(r.run_id), Object.fromEntries(r.datasets.map((d) => [d.dataset, { proposed: d.proposed, created: d.created, open: d.open }])));
    return c.json(r);
  });

  app.get('/:key', async (c) => {
    if (!parseKey(c.req.param('key'))) return c.json({ error: 'not_found' }, 404);
    const r = await comparePair(db, c.req.param('key'), await visible(c.get('staff')));
    return r ? c.json(r) : c.json({ error: 'not_found' }, 404);
  });

  app.post('/:key/decide', async (c) => {
    const b = decisionSchema.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', issues: b.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
    const s = c.get('staff');
    const v = await visible(s);
    const cmp = parseKey(c.req.param('key')) ? await comparePair(db, c.req.param('key'), v) : null;
    if (!cmp) return c.json({ error: 'not_found' }, 404);
    if (!canArea(s, areaOfDataset(cmp.pair.dataset), 'edit')) return c.json({ error: 'forbidden', message: 'Deciding needs the edit right of this dataset.' }, 403);
    try {
      const r = await decidePair(db, c.req.param('key'), b.data, { name: s.name, staffId: s.id, admin: isAdminRole(s.role) }, v);
      await audit(deps, s, b.data.decision === 'same' ? 'merged two duplicate records' : `decided a duplicate pair: ${b.data.decision}`, `${cmp.pair.subject_type}:${cmp.pair.left_id}|${cmp.pair.right_id}`,
        { dataset: cmp.pair.dataset, decision: b.data.decision, keep: b.data.keep ?? null, fields: b.data.fields ?? {}, reason: b.data.reason });
      return c.json(r);
    } catch (e) { return fail(c, e); }
  });

  return app;
}
