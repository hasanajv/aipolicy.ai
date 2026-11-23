// M5.7 admin: synonyms of the public search (migration 194). Mounted at /datasets/search-synonyms (area datasets, the
// route table's /datasets row): reading = datasets:view; proposing, approving and withdrawing = datasets:edit.
// Only approved rows change /v1/search; every change of state is kept (append-only history) and in the activity log.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { clearSynonymCache } from '../modules/search/synonyms.js';

export function searchSynonymsAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  app.get('/', async (c) => {
    const items = (await db.query<any>(`SELECT id::int AS id, term, expands_to, language, note, state, proposed_by, proposed_at, approved_by, approved_at FROM search_synonyms ORDER BY state, term, id`)).rows
      .map((r) => ({ ...r, proposed_at: new Date(r.proposed_at).toISOString(), approved_at: r.approved_at ? new Date(r.approved_at).toISOString() : null }));
    return c.json({ items, note: 'Only approved synonyms are applied to the public search; proposed ones change nothing.' });
  });
  app.post('/', async (c) => {
    const b = z.object({ term: z.string().trim().min(2).max(80), expands_to: z.string().trim().min(2).max(160), language: z.string().regex(/^[a-z]{2,3}$/).nullable().optional(), note: z.string().trim().max(500).nullable().optional() }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    try {
      const id = (await db.query<{ id: string }>(`INSERT INTO search_synonyms (term, term_fold, expands_to, expands_fold, language, note, proposed_by) VALUES ($1,'',$2,'',$3,$4,$5) RETURNING id`,
        [b.data.term, b.data.expands_to, b.data.language ?? null, b.data.note ?? null, c.get('staff').name])).rows[0]!.id;
      await db.query(`INSERT INTO search_synonym_history (synonym_id, from_state, to_state, changed_by) VALUES ($1, NULL, 'proposed', $2)`, [id, c.get('staff').name]);
      await audit(deps, c.get('staff'), 'proposed a search synonym', `${b.data.term} → ${b.data.expands_to}`);
      return c.json({ id: Number(id), state: 'proposed' }, 201);
    } catch (e: any) {
      if (/search_synonyms_pair|duplicate key/.test(String(e?.message))) return c.json({ error: 'exists' }, 409);
      if (/search_synonym_not_itself/.test(String(e?.message))) return c.json({ error: 'same_term' }, 400);
      throw e;
    }
  });
  app.post('/:id/state', async (c) => {
    const id = Number(c.req.param('id'));
    const b = z.object({ state: z.enum(['approved', 'withdrawn']), note: z.string().trim().min(3).max(500) }).strict().safeParse(await readJson(c));
    if (!Number.isInteger(id) || !b.success) return c.json({ error: 'invalid' }, 400);
    const cur = (await db.query<any>(`SELECT state, term, expands_to FROM search_synonyms WHERE id = $1`, [id])).rows[0];
    if (!cur) return c.json({ error: 'not_found' }, 404);
    if (cur.state === b.data.state) return c.json({ error: 'unchanged' }, 409);
    const by = c.get('staff').name;
    await db.query(`UPDATE search_synonyms SET state = $2, approved_by = CASE WHEN $2 = 'approved' THEN $3 ELSE approved_by END, approved_at = CASE WHEN $2 = 'approved' THEN now() ELSE approved_at END WHERE id = $1`, [id, b.data.state, by]);
    await db.query(`INSERT INTO search_synonym_history (synonym_id, from_state, to_state, note, changed_by) VALUES ($1,$2,$3,$4,$5)`, [id, cur.state, b.data.state, b.data.note, by]);
    clearSynonymCache();
    await audit(deps, c.get('staff'), b.data.state === 'approved' ? 'approved a search synonym' : 'withdrew a search synonym', `${cur.term} → ${cur.expands_to}: ${b.data.note}`);
    return c.json({ id, state: b.data.state });
  });
  return app;
}
