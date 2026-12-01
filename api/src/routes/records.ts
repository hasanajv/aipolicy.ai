// Public API of the common record layer (aipolicy 2.0 Phase 2, WP2.1; docs/KNOWLEDGE-ENGINE.md §2), mounted at /v1/records.
// Read-only; PUBLISHED records only; the Bias Registry is never part of it. Labels are DRAFT wording (`wording: 'draft'`):
// the website shows none of them before the owner approves.
//
//   GET /meta                      evidence classes (definitions and rules), the field mapping per family, public records per
//                                  database and evidence class (counts, never a score or a ranking)
//   GET /{dataset}/{id}/meta       one published record in the common shape: Pillar 1 fields, source, verification, evidence
//                                  class with its basis, provenance, history (stored versions) and its graph node
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import { hit } from '../ratelimit.js';
import { commonRecord, evidenceClassDefinitions, evidenceSummary, FIELD_MAP, recordHistory } from '../modules/knowledge/records.js';

const DATASET = /^[a-z][a-z-]{2,40}$/;

export function recordRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  app.use('*', async (c, next) => {
    if (!(await hit(db, deps.cfg.hashSecret, 'records', c.get('clientKey'), 240, 10))) return c.json({ error: 'rate_limited' }, 429);
    await next();
    if (c.res.status === 200) c.header('Cache-Control', 'public, max-age=300');
  });

  app.get('/meta', async (c) => c.json({
    wording: 'draft',
    evidence_classes: await evidenceClassDefinitions(db),
    not_classified: 'A record no rule can classify is shown as not classified, never given a class by guess.',
    field_map: FIELD_MAP,
    datasets: await evidenceSummary(db, { publicOnly: true }),
    notes: ['Counts of published records only. A count is not a measure of quality or importance and is never combined into a score.',
      'The Bias Registry is not part of the common record layer: its reports are confidential and only aggregate statistics are published.'],
  }));

  app.get('/:dataset/:id/meta', async (c) => {
    const dataset = c.req.param('dataset'), id = c.req.param('id');
    if (!DATASET.test(dataset) || dataset === 'bias-registry') return c.json({ error: 'not_found' }, 404);
    const r = await commonRecord(db, dataset, id, { publicOnly: true });
    if (!r) return c.json({ error: 'not_found' }, 404);
    return c.json({ wording: 'draft', record: r, history: await recordHistory(db, r.type, r.id),
      graph: `/v1/graph/records/${r.type}/${encodeURIComponent(r.id)}` });
  });
  return app;
}
