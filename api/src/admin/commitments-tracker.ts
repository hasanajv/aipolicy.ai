// Admin: the owner's review of the Commitments Tracker (Frontier AI & Commitments Observatory; Monday prompt of 7 Dec 2026,
// Phase 2 B and Phase 10 A; docs/COMMITMENTS-TRACKER.md §7). Mounted at /admin/api/commitments-tracker (area observatories:
// view to read, edit to decide). The record list and editor are the scaffold's (/admin/api/observatories/commitments-tracker/
// records…); this file adds:
//
//   GET  /review               everything waiting for the owner, SORTED BY RISK: "not kept" waiting for acceptance (shown
//                              as "not yet assessed"), published under decision P and not yet reviewed, held, not yet published
//   GET  /review.xlsx          the same list as an Excel workbook
//   GET  /due-soon             promises whose check-by date falls in the next 60 days, plus overdue promises not yet assessed
//   GET  /status               the go-live threshold (jobs/commitments-tracker-live.ts)
//   GET  /records/:id/status-history   every status change, dated, with its evidence (internal view: assessed values)
//   POST /records/:id/accept   { note? }      Accept a record published under decision P (reviewed by a person)
//   POST /records/:id/reject   { reason }     Unpublish (or reject) with a reason; never deleted
//   POST /records/:id/fix      { fields, sources?, claims?, note? }   the person's correction, then Accept
//   POST /records/:id/approve  { acknowledge?, note? }  publish a held or waiting record (a person)
//   POST /records/:id/decline  { reason }     decline a held or waiting record (rejected, kept)
//   POST /records/:id/accept-not-kept  { note? }     the owner accepts "not kept": it is shown publicly from now on
//   POST /records/:id/reject-not-kept  { reason }    the owner does not accept "not kept": recorded as "not yet assessed"
// Every decision is in the activity log and the record's versions. No AI.
import { Hono } from 'hono';
import ExcelJS from 'exceljs';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { can, type Capability } from './permissions.js';
import { COMMITMENTS_TRACKER, STATUS, reviewRisk } from '../modules/datasets/commitments-tracker/definition.js';
import { acceptOwnerDecisionRecord, moveRecord, publishRecord, submitRecord, updateRecord, ObservatoryError, NOT_DECIDED_BY_JUDGES, type Actor } from '../modules/observatory/store.js';
import { liveStatus } from '../jobs/commitments-tracker-live.js';
import { safeCell } from '../modules/observatory/public.js';

type Db = Deps['db'];
const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());
const D = 'commitments-tracker';

export interface ReviewItem {
  id: string; title: string; organisation_name: string | null; organisation_type: string | null; instrument_name: string | null; instrument_item: string | null; topic: string | null;
  assessed_status: string; assessed_status_label: string | null; status: string; status_label: string | null; check_by_date: string | null;
  state: string; queue: 'not_kept' | 'awaiting_review' | 'held' | 'waiting'; hold_reason: string | null; hold_id: number | null; check_status: string | null;
  risk: 'high' | 'medium' | 'low'; risk_rank: number; risk_reasons: string[]; published_at: string | null; evidence_url: string | null; sources: number;
}

const BASE = `SELECT o.id, o.title, o.state, o.approval_basis, o.published_at, x.*, h.id::int AS hold_id, h.reason AS hold_reason,
    (SELECT count(*)::int FROM obs_sources s WHERE s.record_id = o.id) AS sources
  FROM obs_records o JOIN ctr_promises x ON x.id = o.id
  LEFT JOIN LATERAL (SELECT id, reason FROM pub_holds p WHERE p.subject_type = 'obs_records' AND p.subject_id = o.id AND p.state = 'held' ORDER BY p.id DESC LIMIT 1) h ON true
  WHERE o.dataset = '${D}'`;

const toItem = (r: any): ReviewItem => {
  const risk = reviewRisk({ ...r, held_reason: r.held_reason ?? (r.hold_id ? r.hold_reason : null) });
  const queue = r.assessed_status === 'not_kept' && !r.not_kept_accepted_at && r.state === 'published' ? 'not_kept'
    : r.state === 'published' ? 'awaiting_review' : r.hold_id ? 'held' : 'waiting';
  return { id: r.id, title: r.title, organisation_name: r.organisation_name, organisation_type: r.organisation_type, instrument_name: r.instrument_name, instrument_item: r.instrument_item, topic: r.topic,
    assessed_status: r.assessed_status, assessed_status_label: STATUS[r.assessed_status]?.label ?? null, status: r.status, status_label: STATUS[r.status]?.label ?? null, check_by_date: r.check_by_date,
    state: r.state, queue, hold_reason: r.hold_reason ?? null, hold_id: r.hold_id ?? null, check_status: r.check_status, risk: risk.level, risk_rank: risk.rank, risk_reasons: risk.reasons,
    published_at: iso(r.published_at), evidence_url: r.assessed_evidence_url ?? null, sources: r.sources };
};

/** Everything waiting for the owner, sorted by risk, then organisation and instrument. */
export async function reviewQueue(db: Db): Promise<ReviewItem[]> {
  const rows = (await db.query<any>(`${BASE} AND ((o.state = 'published' AND ((o.approval_basis = 'owner_decision' AND ${NOT_DECIDED_BY_JUDGES('o')}) OR (x.assessed_status = 'not_kept' AND x.not_kept_accepted_at IS NULL)))
      OR o.state IN ('candidate','in_review') OR h.id IS NOT NULL)`)).rows;
  return rows.map(toItem).sort((a, b) => a.risk_rank - b.risk_rank || String(a.organisation_name).localeCompare(String(b.organisation_name))
    || String(a.instrument_name).localeCompare(String(b.instrument_name)) || a.id.localeCompare(b.id));
}

/** Phase 10 A "Due soon": check-by date in the next `days` days, and overdue promises not yet assessed (published or waiting). */
export async function dueSoon(db: Db, days = 60, today = new Date().toISOString().slice(0, 10)) {
  const until = new Date(Date.parse(`${today}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
  const rows = (await db.query<any>(`${BASE} AND o.state NOT IN ('rejected','archived','unpublished') AND x.check_by_date IS NOT NULL
      AND ((x.check_by_date >= $1 AND x.check_by_date <= $2) OR (x.check_by_date < $1 AND x.assessed_status IN ('not_yet_assessed','not_yet_due')))
    ORDER BY x.check_by_date, o.id`, [today, until])).rows;
  return rows.map((r) => ({ ...toItem(r), due: String(r.check_by_date) < today ? 'overdue' as const : 'due_soon' as const }));
}

export async function statusHistory(db: Pick<Db, 'query'>, id: string) {
  return (await db.query<any>(`SELECT id::int, assessed_status, status, evidence_url, evidence_quote, evidence_type, evidence_date, assessed_on, extended_to, extension_url, not_kept_accepted, changed_at
    FROM ctr_status_history WHERE promise_id = $1 ORDER BY id`, [id])).rows.map((h) => ({ ...h, changed_at: iso(h.changed_at) }));
}

export async function reviewWorkbook(items: ReviewItem[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'aipolicy: Commitments Tracker (review)';
  const rm = wb.addWorksheet('Read me');
  rm.getColumn(1).width = 120;
  for (const l of ['Commitments Tracker: promises waiting for your review, sorted by risk (high first). Internal: not for publication.',
    'Queue: "not_kept" = the assessed status is "not kept", shown publicly as "not yet assessed" until you accept it; "awaiting_review" = published under decision P, not yet reviewed by a person; "held" = held by the independent check or a held category; "waiting" = not yet published.',
    'Decide in the admin panel (Accept, Reject with a reason, Fix; Accept or reject "not kept"; Approve or Decline a held promise). Nothing is deleted.',
    `Exported ${new Date().toISOString().slice(0, 10)}.`]) rm.addRow([safeCell(l)]).alignment = { wrapText: true };
  const ws = wb.addWorksheet('Review', { views: [{ state: 'frozen', ySplit: 1 }] });
  const cols: [string, keyof ReviewItem | ((i: ReviewItem) => unknown), number][] = [
    ['Risk', 'risk', 8], ['Why', (i) => i.risk_reasons.join('; '), 60], ['Queue', 'queue', 16], ['Id', 'id', 14], ['Organisation', 'organisation_name', 28], ['Kind', 'organisation_type', 14],
    ['Instrument', 'instrument_name', 40], ['Item', 'instrument_item', 10], ['Topic', 'topic', 18], ['Status as assessed', 'assessed_status_label', 18], ['Shown as', 'status_label', 18],
    ['Check-by', 'check_by_date', 12], ['Check', 'check_status', 10], ['Held because', 'hold_reason', 50], ['Evidence', 'evidence_url', 50], ['Published', 'published_at', 20], ['Sources', 'sources', 8],
  ];
  ws.columns = cols.map(([header, , width]) => ({ header, width }));
  ws.getRow(1).font = { bold: true };
  for (const i of items) ws.addRow(cols.map(([, k]) => { const v = typeof k === 'function' ? k(i) : i[k]; return typeof v === 'number' ? v : safeCell(v ?? ''); }));
  if (items.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const closeHold = (db: Db, id: string, state: 'published' | 'rejected', by: { name: string; id: string }, note: string | null) =>
  db.query(`UPDATE pub_holds SET state = $2, decided_by = $3, decided_by_staff = $4::uuid, decided_at = now(), decision_note = $5 WHERE subject_type = 'obs_records' AND subject_id = $1 AND state = 'held'`, [id, state, by.name, by.id, note]);

export function commitmentsTrackerAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const person = (c: any): Actor => { const s = c.get('staff'); return { name: s.name, kind: 'person', staffId: s.id }; };
  const mayEdit = (c: any) => can(c.get('staff').accountRole, 'observatories:edit' as Capability);
  const fail = (c: any, e: unknown) => {
    if (e instanceof ObservatoryError) return c.json({ error: e.code, ...e.extra }, e.status as 400);
    if ((e as { code?: string }).code === '23514') return c.json({ error: 'rule', message: (e as Error).message }, 400);
    throw e;
  };
  const row = async (id: string) => (await db.query<any>(`SELECT o.state, o.approval_basis, x.assessed_status, x.not_kept_accepted_at FROM obs_records o JOIN ctr_promises x ON x.id = o.id WHERE o.id = $1 AND o.dataset = '${D}'`, [id])).rows[0] ?? null;

  app.get('/review', async (c) => {
    const items = await reviewQueue(db);
    const counts = Object.fromEntries((['not_kept', 'awaiting_review', 'held', 'waiting'] as const).map((q) => [q, items.filter((i) => i.queue === q).length]));
    return c.json({ items, counts, status: await liveStatus(db) });
  });
  app.get('/review.xlsx', async (c) => {
    const buf = await reviewWorkbook(await reviewQueue(db));
    await audit(deps, c.get('staff'), 'commitments_tracker.review_export', D, {});
    return new Response(new Uint8Array(buf), { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="commitments-tracker-review-${new Date().toISOString().slice(0, 10)}.xlsx"` } });
  });
  app.get('/due-soon', async (c) => c.json({ items: await dueSoon(db), days: 60 }));
  app.get('/status', async (c) => c.json(await liveStatus(db)));
  app.get('/records/:id/status-history', async (c) => {
    const id = c.req.param('id');
    if (!(await row(id))) return c.json({ error: 'not_found' }, 404);
    return c.json({ id, items: await statusHistory(db, id) });
  });

  const reasonBody = z.object({ reason: z.string().trim().min(3).max(1000) }).strict();
  const noteBody = z.object({ note: z.string().max(1000).optional() }).strict();
  app.post('/records/:id/:action', async (c) => {
    const id = c.req.param('id'), action = c.req.param('action');
    if (!mayEdit(c)) return c.json({ error: 'not_allowed' }, 403);
    const cur = await row(id);
    if (!cur) return c.json({ error: 'not_found' }, 404);
    const me = person(c), staff = c.get('staff');
    const body = (await readJson(c)) ?? {};
    try {
      if (action === 'accept') {
        const b = noteBody.safeParse(body);
        if (!b.success) return c.json({ error: 'invalid' }, 400);
        const r = await acceptOwnerDecisionRecord(db, COMMITMENTS_TRACKER, id, me, { note: b.data.note });
        await audit(deps, staff, 'commitments_tracker.accept', id, {});
        return c.json(r);
      }
      if (action === 'accept-not-kept' || action === 'reject-not-kept') {
        if (cur.assessed_status !== 'not_kept' || cur.not_kept_accepted_at) return c.json({ error: 'wrong_state', message: 'Only a "not kept" status that waits for your decision can be decided.' }, 409);
        if (action === 'accept-not-kept') {
          const b = noteBody.safeParse(body);
          if (!b.success) return c.json({ error: 'invalid' }, 400);
          await db.query(`UPDATE ctr_promises SET not_kept_accepted_at = now(), not_kept_accepted_by = $2 WHERE id = $1`, [id, me.name]);
          // the database now shows "not kept" (trigger ctr_promise_status); the public list of changes says so, dated
          if (cur.state === 'published') {
            await db.query(`INSERT INTO obs_changes (record_id, change, note, created_by) VALUES ($1,'status_changed',$2,$3)`, [id, 'Status: not kept (accepted after review).', me.name]);
            await db.query(`UPDATE obs_records SET public_updated_at = now(), updated_at = now() WHERE id = $1`, [id]);
          }
          // the scaffold's trail and record version of the decision
          await updateRecord(db, COMMITMENTS_TRACKER, id, { fields: {} }, me, { note: b.data.note ?? 'The owner accepted the status "not kept".' });
          await audit(deps, staff, 'commitments_tracker.accept_not_kept', id, {});
          return c.json({ id, status: 'not_kept', accepted: true });
        }
        const b = reasonBody.safeParse(body);
        if (!b.success) return c.json({ error: 'reason_required' }, 400);
        const r = await updateRecord(db, COMMITMENTS_TRACKER, id, { fields: { assessed_status: 'not_yet_assessed', assessed_evidence_url: null, assessed_evidence_quote: null, assessed_evidence_type: null, assessed_evidence_date: null } }, me,
          { note: `"Not kept" not accepted: ${b.data.reason}` });
        await db.query(`UPDATE ctr_promises SET check_notes = concat_ws(' ', check_notes, $2::text) WHERE id = $1`, [id, `Owner did not accept "not kept" (${new Date().toISOString().slice(0, 10)}): ${b.data.reason}`]);
        await audit(deps, staff, 'commitments_tracker.reject_not_kept', id, { reason: b.data.reason });
        return c.json({ id, status: (r as any)?.status ?? 'not_yet_assessed', accepted: false });
      }
      if (action === 'reject' || action === 'decline') {
        const b = reasonBody.safeParse(body);
        if (!b.success) return c.json({ error: 'reason_required' }, 400);
        const r = await moveRecord(db, COMMITMENTS_TRACKER, id, cur.state === 'published' ? 'unpublished' : 'rejected', me, b.data.reason);
        await closeHold(db, id, 'rejected', { name: me.name, id: me.staffId! }, b.data.reason);
        await audit(deps, staff, `commitments_tracker.${action}`, id, { reason: b.data.reason, was: cur.state });
        return c.json({ ...r, was: cur.state, correction_suggested: cur.state === 'published' });
      }
      if (action === 'fix') {
        const b = z.object({ fields: z.record(z.string(), z.unknown()).default({}), sources: z.array(z.any()).optional(), claims: z.array(z.any()).optional(), note: z.string().max(1000).optional() }).strict().safeParse(body);
        if (!b.success) return c.json({ error: 'invalid' }, 400);
        await updateRecord(db, COMMITMENTS_TRACKER, id, { fields: b.data.fields, sources: b.data.sources, claims: b.data.claims }, me, { note: b.data.note ?? 'Fixed in the owner\'s review.' });
        const st = (await row(id))!;
        const r = st.state === 'published' && st.approval_basis === 'owner_decision' ? await acceptOwnerDecisionRecord(db, COMMITMENTS_TRACKER, id, me, { note: b.data.note ?? 'Fixed and accepted.' }) : { id, state: st.state };
        await audit(deps, staff, 'commitments_tracker.fix', id, { fields: Object.keys(b.data.fields) });
        return c.json(r);
      }
      if (action === 'approve') {
        const b = z.object({ acknowledge: z.boolean().optional(), note: z.string().max(1000).optional() }).strict().safeParse(body);
        if (!b.success) return c.json({ error: 'invalid' }, 400);
        if (cur.state === 'candidate') await submitRecord(db, COMMITMENTS_TRACKER, id, me, b.data.note ?? null);
        const r = await publishRecord(db, COMMITMENTS_TRACKER, id, me, { acknowledge: b.data.acknowledge, note: b.data.note ?? null });
        await closeHold(db, id, 'published', { name: me.name, id: me.staffId! }, b.data.note ?? null);
        await audit(deps, staff, 'commitments_tracker.approve', id, {});
        return c.json(r);
      }
      return c.json({ error: 'not_found' }, 404);
    } catch (e) { return fail(c, e); }
  });
  return app;
}
