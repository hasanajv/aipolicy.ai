// Public: the dated status history of one promise of the Commitments Tracker (docs/COMMITMENTS-TRACKER.md §4; migration 378).
//   GET /v1/commitments-tracker/records/:id/status-history
// Published promises only; 404 while the dataset is not in development (the scaffold's rollback switch). Each entry is the
// status AS IT WAS SHOWN at that moment: an entry whose assessed status was a "not kept" not yet accepted by the owner shows
// "not yet assessed", without evidence or date (rule 6). The rest of the record's API is the scaffold's (routes/observatory.ts).
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import { STATUS } from '../modules/datasets/commitments-tracker/definition.js';

export function commitmentsTrackerRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  app.get('/records/:id/status-history', async (c) => {
    const ds = (await db.query<{ status: string }>(`SELECT status FROM ds_datasets WHERE id = 'commitments-tracker'`)).rows[0];
    if (!ds || ds.status !== 'in_development') return c.json({ error: 'not_found' }, 404);
    const id = c.req.param('id').toUpperCase();
    if (!/^CT-[0-9A-F]{8,12}$/.test(id)) return c.json({ error: 'not_found' }, 404);
    const pub = (await db.query(`SELECT 1 FROM obs_records WHERE id = $1 AND dataset = 'commitments-tracker' AND state = 'published'`, [id])).rows.length > 0;
    if (!pub) return c.json({ error: 'not_found' }, 404);
    const rows = (await db.query<any>(`SELECT assessed_status, status, evidence_url, evidence_quote, evidence_type, evidence_date, assessed_on, extended_to, extension_url, changed_at
      FROM ctr_status_history WHERE promise_id = $1 ORDER BY id`, [id])).rows;
    const items: any[] = [];
    for (const h of rows) {
      const shown = h.status === h.assessed_status && h.status !== 'not_yet_assessed';
      const e = { status: h.status, status_label: STATUS[h.status]?.label ?? h.status, date_assessed: h.status === h.assessed_status ? h.assessed_on : null,
        evidence_url: shown ? h.evidence_url : null, evidence_quote: shown ? h.evidence_quote : null, evidence_date: shown ? h.evidence_date : null,
        extended_to: h.status === 'extended' ? h.extended_to : null, extension_url: h.status === 'extended' ? h.extension_url : null, recorded_at: new Date(h.changed_at).toISOString() };
      const prev = items[items.length - 1];
      // two entries that look the same publicly (e.g. a masked "not kept" after "not yet assessed") are shown once
      if (prev && prev.status === e.status && prev.evidence_url === e.evidence_url && prev.date_assessed === e.date_assessed && prev.extended_to === e.extended_to) continue;
      items.push(e);
    }
    return c.json({ id, items });
  });
  return app;
}
