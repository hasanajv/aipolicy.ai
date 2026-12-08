// Admin: follow the big debates (Monday prompt of 7 Dec 2026, Phase 10 B-E; docs/DEBATES.md). Mounted at
// /admin/api/debates (area observatories: view to read, edit to decide).
//   GET  /                         every item (current version): kind, state, check, gate, label, held reason; counts;
//                                  "Published, awaiting your review" sorted by risk (held first, then not yet reviewed);
//                                  the debate pages' switch (complete pages that passed the balance check, of 4 needed)
//   GET  /:key/history             the dated history (created, stage changed, published, held, unpublished, reviewed)
//   POST /:key/accept   { note? }  the owner accepts a published item: "reviewed by a person" (a new version)
//   POST /:key/unpublish { reason } unpublish with a reason; never deleted (a new version)
//   POST /:key/publish  { reason } publish a held item after a person's review
//   POST /:key/balance  { status: passed|failed, note?, complete? }  record the balance check of a debate page
//   POST /recheck-bills            re-check the stage of every unfinished bill now (the monthly step does this each month)
// Every decision is in the activity log. No AI.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { can, type Capability } from './permissions.js';
import { current, DEBATES_NEEDED, itemHistory, LABEL_NOT_REVIEWED, markReviewed, recheckBills, recordBalance, setState } from '../modules/debates/index.js';

const KIND_LABEL: Record<string, string> = { bill: 'Bill', compare_row: 'Compare proposals row', debate: 'Debate page', key_text: 'Key text card' };

export async function overview(db: Deps['db']) {
  const rows = await current(db);
  const items = rows.map((r) => {
    const risk = r.state === 'held' ? 0 : r.state === 'published' && r.human_review !== 'individually_reviewed' ? (r.kind === 'debate' || r.data?.disclosure ? 1 : 2) : 3;
    return { key: r.item_key, kind: r.kind, kind_label: KIND_LABEL[r.kind], title: r.data?.short_title ?? r.data?.name ?? r.data?.question ?? r.data?.title ?? r.item_key,
      version: r.version, state: r.state, label: r.state === 'published' && r.human_review !== 'individually_reviewed' ? LABEL_NOT_REVIEWED : r.human_review === 'individually_reviewed' ? 'Reviewed by a person' : null,
      check_status: r.check_status, gate: r.gate, held_reason: r.held_reason, risk, stage: r.kind === 'bill' ? r.data?.stage_reached ?? null : null,
      complete: r.kind === 'debate' ? r.data?.complete === true : null, balance: r.kind === 'debate' ? r.data?.balance_check?.status ?? 'not run' : null,
      updated_at: new Date(r.created_at).toISOString() };
  }).sort((a, b) => a.risk - b.risk || a.kind.localeCompare(b.kind) || String(a.title).localeCompare(String(b.title)));
  const debates = items.filter((i) => i.kind === 'debate');
  const ready = debates.filter((d) => d.state === 'published' && d.complete && d.balance === 'passed').length;
  const counts = Object.fromEntries(['bill', 'compare_row', 'debate', 'key_text'].map((k) => [k, { all: items.filter((i) => i.kind === k).length, published: items.filter((i) => i.kind === k && i.state === 'published').length, held: items.filter((i) => i.kind === k && i.state === 'held').length }]));
  return { items, counts, awaiting: items.filter((i) => i.state === 'published' && i.label === LABEL_NOT_REVIEWED).length,
    debateSwitch: { ready, needed: DEBATES_NEEDED, on: ready >= DEBATES_NEEDED, total: debates.length } };
}

export function debatesAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const by = (c: any) => c.get('staff').name as string;
  const mayEdit = (c: any) => can(c.get('staff').accountRole, 'observatories:edit' as Capability);
  const KEY = /^p10-[a-z0-9-]+$/;
  app.get('/', async (c) => c.json(await overview(db)));
  app.get('/:key/history', async (c) => { const k = c.req.param('key'); if (!KEY.test(k)) return c.json({ error: 'not_found' }, 404); return c.json({ items: await itemHistory(db, k) }); });
  const reason = z.object({ reason: z.string().trim().min(3).max(1000) });
  app.post('/:key/accept', async (c) => {
    if (!mayEdit(c)) return c.json({ error: 'forbidden' }, 403);
    const k = c.req.param('key'); const b = z.object({ note: z.string().max(1000).optional() }).safeParse(await readJson(c));
    if (!KEY.test(k) || !b.success) return c.json({ error: 'invalid' }, 400);
    if (!(await markReviewed(db, k, { by: by(c), note: b.data.note ?? null }))) return c.json({ error: 'not_published' }, 409);
    await audit(deps, c.get('staff'), 'debates.accept', k, {});
    return c.json({ ok: true });
  });
  for (const [path, to] of [['unpublish', 'unpublished'], ['publish', 'published']] as const) {
    app.post(`/:key/${path}`, async (c) => {
      if (!mayEdit(c)) return c.json({ error: 'forbidden' }, 403);
      const k = c.req.param('key'); const b = reason.safeParse(await readJson(c));
      if (!KEY.test(k) || !b.success) return c.json({ error: 'reason_required' }, 400);
      if (!(await setState(db, k, to, { by: by(c), reason: b.data.reason }))) return c.json({ error: 'not_found' }, 404);
      await audit(deps, c.get('staff'), `debates.${path}`, k, { reason: b.data.reason });
      return c.json({ ok: true });
    });
  }
  app.post('/:key/balance', async (c) => {
    if (!mayEdit(c)) return c.json({ error: 'forbidden' }, 403);
    const k = c.req.param('key'); const b = z.object({ status: z.enum(['passed', 'failed']), note: z.string().max(2000).optional(), complete: z.boolean().optional() }).safeParse(await readJson(c));
    if (!KEY.test(k) || !b.success) return c.json({ error: 'invalid' }, 400);
    if (!(await recordBalance(db, k, { by: by(c), status: b.data.status, note: b.data.note ?? null, complete: b.data.complete }))) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), 'debates.balance', k, { status: b.data.status });
    return c.json({ ok: true });
  });
  app.post('/recheck-bills', async (c) => {
    if (!mayEdit(c)) return c.json({ error: 'forbidden' }, 403);
    const fetcher = async (u: string) => { const r = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(20_000), headers: { 'User-Agent': 'aipolicy bill status check' } }); return { ok: r.ok, status: r.status, text: () => r.text() }; };
    const out = await recheckBills(db, fetcher, { by: by(c) });
    await audit(deps, c.get('staff'), 'debates.recheck_bills', 'bills', { moved: out.moved.length });
    return c.json(out);
  });
  return app;
}
