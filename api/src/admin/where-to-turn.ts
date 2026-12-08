// Admin: the owner's review of Where to turn (database 9; Monday prompt of 7 Dec 2026, Phase 2 A; docs/WHERE-TO-TURN.md §7).
// Mounted at /admin/api/where-to-turn (area observatories: view to read, edit to decide). The record list and the record
// editor are the scaffold's (/admin/api/observatories/where-to-turn/records…); this file adds the review of decision P:
//
//   GET  /review              everything waiting for the owner, SORTED BY RISK (high → low), each with its risk reasons:
//                             published, awaiting your review (approval by owner decision, not reviewed by a person);
//                             held (pub_holds: uncertain or failed check, failed gate, held reason); candidates and in review
//   GET  /review.xlsx         the same list as an Excel workbook (Read me + Review sheet) for review outside the panel
//   GET  /status              the go-live threshold (jobs/where-to-turn-live.ts)
//   POST /records/:id/accept  { note? }            Accept: a published route becomes reviewed by a person (Verified)
//   POST /records/:id/reject  { reason }           Reject: published → unpublished (never deleted, the reason kept);
//                                                  not yet published → rejected; its hold is closed as rejected
//   POST /records/:id/fix     { fields, sources?, claims?, note? }   Fix: the person's correction, then Accept (published)
//   POST /records/:id/approve { acknowledge?, note? }   Approve a held or waiting route: sent to review and published by a person
//   POST /records/:id/decline { reason }          Decline a held or waiting route (rejected, kept)
// Every decision is in the activity log. No AI.
import { Hono } from 'hono';
import ExcelJS from 'exceljs';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { can, type Capability } from './permissions.js';
import { WHERE_TO_TURN, AUTHORITY_TYPE, reviewRisk, unquotedFields } from '../modules/datasets/where-to-turn/definition.js';
import { acceptOwnerDecisionRecord, loadRecord, moveRecord, publishRecord, submitRecord, updateRecord, ObservatoryError, NOT_DECIDED_BY_JUDGES, type Actor } from '../modules/observatory/store.js';
import { liveStatus } from '../jobs/where-to-turn-live.js';
import { safeCell } from '../modules/observatory/public.js';

type Db = Deps['db'];
const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());

export interface ReviewItem {
  id: string; title: string; country: string | null; subnational_unit: string | null; authority_name: string | null; authority_type: string | null; authority_type_label: string | null;
  state: string; queue: 'awaiting_review' | 'held' | 'waiting'; hold_reason: string | null; hold_id: number | null; check_status: string | null;
  risk: 'high' | 'medium' | 'low'; risk_rank: number; risk_reasons: string[]; date_retrieved: string | null; published_at: string | null; complaint_page_url: string | null; sources: number;
}

/** Everything waiting for the owner in this database, sorted by risk, then country and authority. */
export async function reviewQueue(db: Db): Promise<ReviewItem[]> {
  const rows = (await db.query<any>(`SELECT o.id, o.title, o.country, o.state, o.approval_basis, o.published_at, x.*,
      h.id::int AS hold_id, h.reason AS hold_reason, (SELECT count(*)::int FROM obs_sources s WHERE s.record_id = o.id) AS sources
    FROM obs_records o JOIN wtt_routes x ON x.id = o.id
    LEFT JOIN LATERAL (SELECT id, reason FROM pub_holds p WHERE p.subject_type = 'obs_records' AND p.subject_id = o.id AND p.state = 'held' ORDER BY p.id DESC LIMIT 1) h ON true
    WHERE o.dataset = 'where-to-turn' AND ((o.state = 'published' AND o.approval_basis = 'owner_decision' AND ${NOT_DECIDED_BY_JUDGES('o')}) OR o.state IN ('candidate','in_review') OR h.id IS NOT NULL)`)).rows;
  const items: ReviewItem[] = [];
  for (const r of rows) {
    const full = (await loadRecord(db, WHERE_TO_TURN, r.id))!;
    const risk = reviewRisk({ ...r, held_reason: r.held_reason ?? (r.hold_id ? r.hold_reason : null) }, unquotedFields(full).length);
    items.push({ id: r.id, title: r.title, country: r.country, subnational_unit: r.subnational_unit, authority_name: r.authority_name, authority_type: r.authority_type,
      authority_type_label: AUTHORITY_TYPE[r.authority_type]?.label ?? null, state: r.state,
      queue: r.state === 'published' ? 'awaiting_review' : r.hold_id ? 'held' : 'waiting', hold_reason: r.hold_reason ?? null, hold_id: r.hold_id ?? null, check_status: r.check_status,
      risk: risk.level, risk_rank: risk.rank, risk_reasons: risk.reasons, date_retrieved: r.date_retrieved, published_at: iso(r.published_at), complaint_page_url: r.complaint_page_url, sources: r.sources });
  }
  return items.sort((a, b) => a.risk_rank - b.risk_rank || String(a.country).localeCompare(String(b.country)) || String(a.authority_name).localeCompare(String(b.authority_name)) || a.id.localeCompare(b.id));
}

export async function reviewWorkbook(items: ReviewItem[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'aipolicy: Where to turn (review)';
  const rm = wb.addWorksheet('Read me');
  rm.getColumn(1).width = 120;
  for (const l of ['Where to turn: routes waiting for your review, sorted by risk (high first). Internal: not for publication.',
    'Queue: "awaiting_review" = published under decision P, not yet reviewed by a person; "held" = held by the independent check or a held category; "waiting" = not yet published.',
    'Decide in the admin panel (Accept, Reject with a reason, Fix; Approve or Decline a held route). A rejected route is unpublished, never deleted.',
    `Exported ${new Date().toISOString().slice(0, 10)}.`]) rm.addRow([safeCell(l)]).alignment = { wrapText: true };
  const ws = wb.addWorksheet('Review', { views: [{ state: 'frozen', ySplit: 1 }] });
  const cols: [string, keyof ReviewItem | ((i: ReviewItem) => unknown), number][] = [
    ['Risk', 'risk', 8], ['Why', (i) => i.risk_reasons.join('; '), 60], ['Queue', 'queue', 16], ['Id', 'id', 14], ['Country', 'country', 8], ['Sub-national unit', 'subnational_unit', 14],
    ['Authority', 'authority_name', 40], ['Type', 'authority_type_label', 22], ['Check', 'check_status', 10], ['Held because', 'hold_reason', 50], ['Retrieved', 'date_retrieved', 12],
    ['Published', 'published_at', 20], ['Complaint page', 'complaint_page_url', 50], ['Sources', 'sources', 8],
  ];
  ws.columns = cols.map(([header, , width]) => ({ header, width }));
  ws.getRow(1).font = { bold: true };
  for (const i of items) ws.addRow(cols.map(([, k]) => { const v = typeof k === 'function' ? k(i) : i[k]; return typeof v === 'number' ? v : safeCell(v ?? ''); }));
  if (items.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const closeHold = (db: Db, id: string, state: 'published' | 'rejected', by: { name: string; id: string }, note: string | null) =>
  db.query(`UPDATE pub_holds SET state = $2, decided_by = $3, decided_by_staff = $4::uuid, decided_at = now(), decision_note = $5 WHERE subject_type = 'obs_records' AND subject_id = $1 AND state = 'held'`, [id, state, by.name, by.id, note]);

export function whereToTurnAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const person = (c: any): Actor => { const s = c.get('staff'); return { name: s.name, kind: 'person', staffId: s.id }; };
  const mayEdit = (c: any) => can(c.get('staff').accountRole, 'observatories:edit' as Capability);
  const fail = (c: any, e: unknown) => {
    if (e instanceof ObservatoryError) return c.json({ error: e.code, ...e.extra }, e.status as 400);
    if ((e as { code?: string }).code === '23514') return c.json({ error: 'rule', message: (e as Error).message }, 400);
    throw e;
  };
  const exists = async (id: string) => (await db.query(`SELECT 1 FROM obs_records WHERE id = $1 AND dataset = 'where-to-turn'`, [id])).rows.length > 0;

  app.get('/review', async (c) => {
    const items = await reviewQueue(db);
    const counts = { awaiting_review: items.filter((i) => i.queue === 'awaiting_review').length, held: items.filter((i) => i.queue === 'held').length, waiting: items.filter((i) => i.queue === 'waiting').length };
    return c.json({ items, counts, status: await liveStatus(db) });
  });
  app.get('/review.xlsx', async (c) => {
    const buf = await reviewWorkbook(await reviewQueue(db));
    await audit(deps, c.get('staff'), 'where_to_turn.review_export', 'where-to-turn', {});
    return new Response(new Uint8Array(buf), { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="where-to-turn-review-${new Date().toISOString().slice(0, 10)}.xlsx"` } });
  });
  app.get('/status', async (c) => c.json(await liveStatus(db)));

  const reasonBody = z.object({ reason: z.string().trim().min(3).max(1000) }).strict();
  app.post('/records/:id/:action', async (c) => {
    const id = c.req.param('id'), action = c.req.param('action');
    if (!mayEdit(c)) return c.json({ error: 'not_allowed' }, 403);
    if (!(await exists(id))) return c.json({ error: 'not_found' }, 404);
    const me = person(c), staff = c.get('staff');
    const body = (await readJson(c)) ?? {};
    try {
      if (action === 'accept') {
        const b = z.object({ note: z.string().max(1000).optional() }).strict().safeParse(body);
        if (!b.success) return c.json({ error: 'invalid' }, 400);
        const r = await acceptOwnerDecisionRecord(db, WHERE_TO_TURN, id, me, { note: b.data.note });
        await audit(deps, staff, 'where_to_turn.accept', id, {});
        return c.json(r);
      }
      if (action === 'reject' || action === 'decline') {
        const b = reasonBody.safeParse(body);
        if (!b.success) return c.json({ error: 'reason_required' }, 400);
        const state = (await db.query<{ state: string }>(`SELECT state FROM obs_records WHERE id = $1`, [id])).rows[0]!.state;
        const r = await moveRecord(db, WHERE_TO_TURN, id, state === 'published' ? 'unpublished' : 'rejected', me, b.data.reason);
        await closeHold(db, id, 'rejected', { name: me.name, id: me.staffId! }, b.data.reason);
        await audit(deps, staff, `where_to_turn.${action}`, id, { reason: b.data.reason, was: state });
        // A substantive change to a record that was public gets a dated entry on the public Corrections page (rule 6):
        // the panel opens the Corrections form with this record when `correction_suggested` is true.
        return c.json({ ...r, was: state, correction_suggested: state === 'published' });
      }
      if (action === 'fix') {
        const b = z.object({ fields: z.record(z.string(), z.unknown()).default({}), sources: z.array(z.any()).optional(), claims: z.array(z.any()).optional(), note: z.string().max(1000).optional() }).strict().safeParse(body);
        if (!b.success) return c.json({ error: 'invalid' }, 400);
        await updateRecord(db, WHERE_TO_TURN, id, { fields: b.data.fields, sources: b.data.sources, claims: b.data.claims }, me, { note: b.data.note ?? 'Fixed in the owner\'s review.' });
        const st = (await db.query<{ state: string; approval_basis: string }>(`SELECT state, approval_basis FROM obs_records WHERE id = $1`, [id])).rows[0]!;
        const r = st.state === 'published' && st.approval_basis === 'owner_decision' ? await acceptOwnerDecisionRecord(db, WHERE_TO_TURN, id, me, { note: b.data.note ?? 'Fixed and accepted.' }) : { id, state: st.state };
        await audit(deps, staff, 'where_to_turn.fix', id, { fields: Object.keys(b.data.fields) });
        return c.json(r);
      }
      if (action === 'approve') {
        const b = z.object({ acknowledge: z.boolean().optional(), note: z.string().max(1000).optional() }).strict().safeParse(body);
        if (!b.success) return c.json({ error: 'invalid' }, 400);
        const state = (await db.query<{ state: string }>(`SELECT state FROM obs_records WHERE id = $1`, [id])).rows[0]!.state;
        if (state === 'candidate') await submitRecord(db, WHERE_TO_TURN, id, me, b.data.note ?? null);
        const r = await publishRecord(db, WHERE_TO_TURN, id, me, { acknowledge: b.data.acknowledge, note: b.data.note ?? null });
        await closeHold(db, id, 'published', { name: me.name, id: me.staffId! }, b.data.note ?? null);
        await audit(deps, staff, 'where_to_turn.approve', id, {});
        return c.json(r);
      }
      return c.json({ error: 'not_found' }, 404);
    } catch (e) { return fail(c, e); }
  });
  return app;
}
