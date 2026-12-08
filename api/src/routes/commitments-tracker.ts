// Public: the dated status history of one promise of the Commitments Tracker (docs/COMMITMENTS-TRACKER.md §4; migration 378).
//   GET /v1/commitments-tracker/records/:id/status-history
//   GET /v1/commitments-tracker/due-soon   (Phase 10 A) "Due soon": published promises whose check-by date falls in the next 60
//       days, plus those past it and not yet assessed; "Recently checked": published promises assessed in the last 90 days.
//       From records only; the PUBLIC status (a "not kept" not yet accepted shows as "not yet assessed").
// Published promises only; 404 while the dataset is not in development (the scaffold's rollback switch). Each entry is the
// status AS IT WAS SHOWN at that moment: an entry whose assessed status was a "not kept" not yet accepted by the owner shows
// "not yet assessed", without evidence or date (rule 6). The rest of the record's API is the scaffold's (routes/observatory.ts).
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import { STATUS } from '../modules/datasets/commitments-tracker/definition.js';

const COLS = `o.id, x.organisation_name, x.instrument_name, x.promise_summary, x.status, x.check_by_date, x.date_assessed, x.extended_to`;
const item = (r: any, today: string) => ({ id: r.id, organisation_name: r.organisation_name, instrument_name: r.instrument_name, promise_summary: r.promise_summary,
  status: r.status, status_label: STATUS[r.status]?.label ?? r.status, check_by_date: r.check_by_date, date_assessed: r.date_assessed, extended_to: r.status === 'extended' ? r.extended_to : null,
  overdue: !!r.check_by_date && String(r.check_by_date) < today });
/** Phase 10 A, public: "Due soon" and "Recently checked", published promises only, public status only. */
export async function publicDueSoon(db: Deps['db'], today = new Date().toISOString().slice(0, 10), days = 60, recentDays = 90) {
  const until = new Date(Date.parse(`${today}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
  const since = new Date(Date.parse(`${today}T00:00:00Z`) - recentDays * 86400000).toISOString().slice(0, 10);
  const base = `FROM obs_records o JOIN ctr_promises x ON x.id = o.id WHERE o.dataset = 'commitments-tracker' AND o.state = 'published'`;
  const due = (await db.query<any>(`SELECT ${COLS} ${base} AND x.check_by_date IS NOT NULL AND ((x.check_by_date >= $1 AND x.check_by_date <= $2)
      OR (x.check_by_date < $1 AND x.status IN ('not_yet_assessed','not_yet_due'))) ORDER BY x.check_by_date, o.id LIMIT 50`, [today, until])).rows;
  const recent = (await db.query<any>(`SELECT ${COLS} ${base} AND x.date_assessed IS NOT NULL AND x.date_assessed >= $1 AND x.date_assessed <= $2 AND x.status <> 'not_yet_assessed'
      ORDER BY x.date_assessed DESC, o.id LIMIT 20`, [since, today])).rows;
  return { today, days, recent_days: recentDays, due: due.map((r) => item(r, today)), recent: recent.map((r) => item(r, today)) };
}

export function commitmentsTrackerRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  app.get('/due-soon', async (c) => {
    const ds = (await db.query<{ status: string }>(`SELECT status FROM ds_datasets WHERE id = 'commitments-tracker'`)).rows[0];
    if (!ds || ds.status !== 'in_development') return c.json({ error: 'not_found' }, 404);
    return c.json(await publicDueSoon(db));
  });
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
