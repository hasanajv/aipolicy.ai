// M2.10 admin: provenance of the Register's derived codes; a person confirms or corrects a coded field (internal).
// Mounted at /intel/register-coding (area hub, the route table's /intel row): reading = hub:view, confirming = hub:edit.
// GET /review (24 Nov 2026): the keyword-rule codes of policy area, function and role in decisions that are not public
// until a person checks them (owner: "Hide until a person checks"); confirming or correcting one makes it public.
// Proposals of the automated source audit of 24 Nov 2026 (algo_coding_proposals, migration 208) head that list; they are
// not public until a staff member confirms or corrects them here. This route is the only caller of confirmCoding: every
// confirmation is an authenticated staff action, recorded in that staff member's name.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { confirmCoding, codingProvenance, provenanceTotals, reviewList } from '../algorithms/coding.js';

export function registerCodingAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  app.get('/', async (c) => c.json(await provenanceTotals(db)));
  app.get('/review', async (c) => c.json(await reviewList(db, { field: c.req.query('field'), source: c.req.query('source'), q: c.req.query('q'), page: Number(c.req.query('page')) || 1 })));
  app.get('/:id', async (c) => c.json({ system_id: c.req.param('id'), fields: await codingProvenance(db, c.req.param('id')) }));
  app.post('/:id/confirm', async (c) => {
    const b = z.object({ field: z.string(), code: z.string().max(60), note: z.string().trim().min(3).max(1000) }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    try {
      const r = await confirmCoding(db, c.req.param('id'), b.data.field, b.data.code, b.data.note, c.get('staff').name);
      await audit(deps, c.get('staff'), 'confirmed a Register code', `${r.system_id} ${r.field}: ${r.previous.code} (${r.previous.basis}) → ${r.code}${r.proposal ? ` (audit proposal ${r.proposal.code}: ${r.proposal.outcome})` : ''} — ${b.data.note}`);
      return c.json(r);
    } catch (e: any) {
      if (e?.code && e?.status) return c.json({ error: e.code, message: e.message }, e.status);
      throw e;
    }
  });
  return app;
}
