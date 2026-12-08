// Admin: the owner's review of the Public AI Procurement Database (database 10; Monday prompt of 7 Dec 2026, Phase 2 C;
// docs/PROCUREMENT.md §7). Mounted at /admin/api/public-procurement (area observatories: view to read, edit to decide). The
// record list and editor are the scaffold's (/admin/api/observatories/public-procurement/records…); this file adds:
//
//   GET  /review              everything waiting for the owner, SORTED BY RISK: published under decision P and not yet
//                             reviewed by a person; held (pub_holds); candidates and in review. A record decided by the
//                             independent judges (owner decision 17 of 8 Dec 2026: no human review queue) is not listed.
//   GET  /review.xlsx         the same list as an Excel workbook
//   GET  /leads               "BOUGHT BUT NOT REGISTERED": contracts whose system was searched for in the Global Algorithm
//                             Register and not found. ADMIN ONLY, a lead for review, never published as a finding.
//   POST /records/:id/register { register_entry_id | null, register_status?, note? }   link to a Register entry (or record
//                             that it was not found / not checked)
//   GET  /rules               the search rules versions (the rule-change log); POST /rules a new version (never an edit)
//   GET  /coverage            the recorded search runs; POST /coverage records one run (what it covered, complete or not)
//   GET  /status              the go-live threshold (jobs/public-procurement-live.ts)
//   POST /records/:id/accept | reject | fix | approve | decline   — as Where to turn (admin/where-to-turn.ts)
// Every decision is in the activity log. No AI. Nothing is deleted.
import { Hono } from 'hono';
import ExcelJS from 'exceljs';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { can, type Capability } from './permissions.js';
import { PUBLIC_PROCUREMENT, NOTICE_KIND, PORTAL, reviewRisk, unquotedFields } from '../modules/datasets/public-procurement/definition.js';
import { acceptOwnerDecisionRecord, loadRecord, moveRecord, publishRecord, submitRecord, updateRecord, ObservatoryError, NOT_DECIDED_BY_JUDGES, type Actor } from '../modules/observatory/store.js';
import { liveStatus, PORTALS } from '../jobs/public-procurement-live.js';
import { safeCell } from '../modules/observatory/public.js';

type Db = Deps['db'];
const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());
const DS = 'public-procurement';

export interface ReviewItem {
  id: string; title: string; country: string | null; buyer_name: string | null; notice_kind: string | null; notice_kind_label: string | null; portal_label: string | null;
  notice_id: string | null; notice_url: string | null; state: string; queue: 'awaiting_review' | 'held' | 'waiting'; hold_reason: string | null; hold_id: number | null; check_status: string | null;
  risk: 'high' | 'medium' | 'low'; risk_rank: number; risk_reasons: string[]; notice_date: string | null; published_at: string | null; register_status: string | null; sources: number;
}

export async function reviewQueue(db: Db): Promise<ReviewItem[]> {
  const rows = (await db.query<any>(`SELECT o.id, o.title, o.country, o.state, o.approval_basis, o.published_at, x.*,
      h.id::int AS hold_id, h.reason AS hold_reason, (SELECT count(*)::int FROM obs_sources s WHERE s.record_id = o.id) AS sources
    FROM obs_records o JOIN ppr_contracts x ON x.id = o.id
    LEFT JOIN LATERAL (SELECT id, reason FROM pub_holds p WHERE p.subject_type = 'obs_records' AND p.subject_id = o.id AND p.state = 'held' ORDER BY p.id DESC LIMIT 1) h ON true
    WHERE o.dataset = '${DS}' AND ((o.state = 'published' AND o.approval_basis = 'owner_decision' AND ${NOT_DECIDED_BY_JUDGES('o')}) OR o.state IN ('candidate','in_review') OR h.id IS NOT NULL)`)).rows;
  const items: ReviewItem[] = [];
  for (const r of rows) {
    const full = (await loadRecord(db, PUBLIC_PROCUREMENT, r.id))!;
    const risk = reviewRisk({ ...r, value_amount: r.value_amount == null ? null : Number(r.value_amount), held_reason: r.held_reason ?? (r.hold_id ? r.hold_reason : null) }, unquotedFields(full).length);
    items.push({ id: r.id, title: r.title, country: r.country, buyer_name: r.buyer_name, notice_kind: r.notice_kind, notice_kind_label: NOTICE_KIND[r.notice_kind]?.label ?? null,
      portal_label: PORTAL[r.portal]?.label ?? null, notice_id: r.notice_id, notice_url: r.notice_url, state: r.state,
      queue: r.state === 'published' ? 'awaiting_review' : r.hold_id ? 'held' : 'waiting', hold_reason: r.hold_reason ?? null, hold_id: r.hold_id ?? null, check_status: r.check_status,
      risk: risk.level, risk_rank: risk.rank, risk_reasons: risk.reasons, notice_date: r.notice_date, published_at: iso(r.published_at), register_status: r.register_status, sources: r.sources });
  }
  return items.sort((a, b) => a.risk_rank - b.risk_rank || String(a.country).localeCompare(String(b.country)) || String(a.buyer_name).localeCompare(String(b.buyer_name)) || a.id.localeCompare(b.id));
}

/** "Bought but not registered": admin only, a lead for review — never a finding, never public. */
export async function leads(db: Db) {
  return (await db.query<any>(`SELECT o.id, o.title, o.country, o.state, x.buyer_name, x.suppliers, x.notice_id, x.notice_url, x.notice_date, x.register_note, x.why_ai_quote
      FROM obs_records o JOIN ppr_contracts x ON x.id = o.id
     WHERE o.dataset = '${DS}' AND x.register_status = 'not_found' AND o.state NOT IN ('rejected','archived')
     ORDER BY o.country, lower(x.buyer_name), o.id`)).rows;
}

export async function reviewWorkbook(items: ReviewItem[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'aipolicy: Public AI Procurement Database (review)';
  const rm = wb.addWorksheet('Read me');
  rm.getColumn(1).width = 120;
  for (const l of ['Public AI Procurement Database: contracts waiting for your review, sorted by risk (high first). Internal: not for publication.',
    'Queue: "awaiting_review" = published under decision P, not yet reviewed by a person; "held" = held by the check or a held category; "waiting" = not yet published.',
    '"Register check" is internal. "not_found" is a lead (bought but not registered), never a published finding.',
    `Exported ${new Date().toISOString().slice(0, 10)}.`]) rm.addRow([safeCell(l)]).alignment = { wrapText: true };
  const ws = wb.addWorksheet('Review', { views: [{ state: 'frozen', ySplit: 1 }] });
  const cols: [string, keyof ReviewItem | ((i: ReviewItem) => unknown), number][] = [
    ['Risk', 'risk', 8], ['Why', (i) => i.risk_reasons.join('; '), 60], ['Queue', 'queue', 16], ['Id', 'id', 14], ['Country', 'country', 8], ['Buyer', 'buyer_name', 40],
    ['Kind', 'notice_kind_label', 16], ['Portal', 'portal_label', 24], ['Notice id', 'notice_id', 24], ['Check', 'check_status', 10], ['Held because', 'hold_reason', 50],
    ['Notice date', 'notice_date', 12], ['Published', 'published_at', 20], ['Register check', 'register_status', 14], ['Notice', 'notice_url', 50], ['Sources', 'sources', 8],
  ];
  ws.columns = cols.map(([header, , width]) => ({ header, width }));
  ws.getRow(1).font = { bold: true };
  for (const i of items) ws.addRow(cols.map(([, k]) => { const v = typeof k === 'function' ? k(i) : i[k]; return typeof v === 'number' ? v : safeCell(v ?? ''); }));
  if (items.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const closeHold = (db: Db, id: string, state: 'published' | 'rejected', by: { name: string; id: string }, note: string | null) =>
  db.query(`UPDATE pub_holds SET state = $2, decided_by = $3, decided_by_staff = $4::uuid, decided_at = now(), decision_note = $5 WHERE subject_type = 'obs_records' AND subject_id = $1 AND state = 'held'`, [id, state, by.name, by.id, note]);

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const coverageBody = z.object({
  jurisdiction: z.enum(['EU', 'US', 'UK']), portal: z.enum(['ted', 'sam_gov', 'usaspending', 'contracts_finder', 'find_a_tender', 'other_official']), notice_kind: z.enum(['award', 'tender']),
  period_from: ymd, period_to: ymd, rules_version: z.string().regex(/^[A-Z]{2}-\d+$/), searched_on: ymd, complete: z.boolean(),
  candidates: z.number().int().min(0).nullable().optional(), records: z.number().int().min(0).nullable().optional(), excluded: z.number().int().min(0).nullable().optional(), note: z.string().max(2000).nullable().optional(),
}).strict();
const ruleBody = z.object({ version: z.string().regex(/^[A-Z]{2}-\d+$/), jurisdiction: z.enum(['EU', 'US', 'UK']), written_on: ymd, replaces: z.string().regex(/^[A-Z]{2}-\d+$/).nullable().optional(),
  change_reason: z.string().trim().min(3).max(4000).nullable().optional(), document: z.string().trim().min(3).max(500) }).strict();

export function publicProcurementAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const person = (c: any): Actor => { const s = c.get('staff'); return { name: s.name, kind: 'person', staffId: s.id }; };
  const mayEdit = (c: any) => can(c.get('staff').accountRole, 'observatories:edit' as Capability);
  const fail = (c: any, e: unknown) => {
    if (e instanceof ObservatoryError) return c.json({ error: e.code, ...e.extra }, e.status as 400);
    const code = (e as { code?: string }).code;
    if (code === '23514' || code === '23503' || code === '23505') return c.json({ error: 'rule', message: (e as Error).message }, 400);
    throw e;
  };
  const exists = async (id: string) => (await db.query(`SELECT 1 FROM obs_records WHERE id = $1 AND dataset = '${DS}'`, [id])).rows.length > 0;

  app.get('/review', async (c) => {
    const items = await reviewQueue(db);
    const counts = { awaiting_review: items.filter((i) => i.queue === 'awaiting_review').length, held: items.filter((i) => i.queue === 'held').length, waiting: items.filter((i) => i.queue === 'waiting').length };
    return c.json({ items, counts, leads: (await leads(db)).length, status: await liveStatus(db) });
  });
  app.get('/review.xlsx', async (c) => {
    const buf = await reviewWorkbook(await reviewQueue(db));
    await audit(deps, c.get('staff'), 'public_procurement.review_export', DS, {});
    return new Response(new Uint8Array(buf), { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="public-procurement-review-${new Date().toISOString().slice(0, 10)}.xlsx"` } });
  });
  app.get('/leads', async (c) => c.json({ items: await leads(db), note: 'Bought but not registered: leads for review only. Never published as a finding.' }));
  app.get('/status', async (c) => c.json(await liveStatus(db)));
  app.get('/rules', async (c) => c.json({ items: (await db.query(`SELECT version, jurisdiction, written_on::text, replaces, change_reason, document, recorded_by, recorded_at FROM ppr_search_rules ORDER BY jurisdiction, version`)).rows }));
  app.post('/rules', async (c) => {
    if (!mayEdit(c)) return c.json({ error: 'not_allowed' }, 403);
    const b = ruleBody.safeParse((await readJson(c)) ?? {});
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    if (b.data.replaces && !b.data.change_reason) return c.json({ error: 'change_reason_required' }, 400);
    try {
      const r = await db.query(`INSERT INTO ppr_search_rules (version, jurisdiction, written_on, replaces, change_reason, document, recorded_by) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (version) DO NOTHING RETURNING version`,
        [b.data.version, b.data.jurisdiction, b.data.written_on, b.data.replaces ?? null, b.data.change_reason ?? null, b.data.document, c.get('staff').name]);
      if (!r.rows.length) return c.json({ error: 'version_exists', message: 'A rules version is never edited: write a new version with the reason for the change.' }, 409);
      await audit(deps, c.get('staff'), 'public_procurement.rules', b.data.version, { replaces: b.data.replaces ?? null });
      return c.json({ ok: true, version: b.data.version }, 201);
    } catch (e) { return fail(c, e); }
  });
  app.get('/coverage', async (c) => c.json({ items: (await db.query(`SELECT id::int, jurisdiction, portal, notice_kind, period_from::text, period_to::text, rules_version, searched_on::text, complete, candidates, records, excluded, note, recorded_by, recorded_at
      FROM ppr_search_coverage ORDER BY jurisdiction, portal, notice_kind, searched_on DESC`)).rows, portals: PORTALS }));
  app.post('/coverage', async (c) => {
    if (!mayEdit(c)) return c.json({ error: 'not_allowed' }, 403);
    const b = coverageBody.safeParse((await readJson(c)) ?? {});
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const d = b.data;
    try {
      const r = await db.query<{ id: number }>(`INSERT INTO ppr_search_coverage (jurisdiction, portal, notice_kind, period_from, period_to, rules_version, searched_on, complete, candidates, records, excluded, note, recorded_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) ON CONFLICT DO NOTHING RETURNING id::int`,
        [d.jurisdiction, d.portal, d.notice_kind, d.period_from, d.period_to, d.rules_version, d.searched_on, d.complete, d.candidates ?? null, d.records ?? null, d.excluded ?? null, d.note ?? null, c.get('staff').name]);
      if (!r.rows.length) return c.json({ error: 'exists' }, 409);
      await audit(deps, c.get('staff'), 'public_procurement.coverage', d.jurisdiction, { portal: d.portal, kind: d.notice_kind, complete: d.complete });
      return c.json({ ok: true, id: r.rows[0]!.id }, 201);
    } catch (e) { return fail(c, e); }
  });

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
        const r = await acceptOwnerDecisionRecord(db, PUBLIC_PROCUREMENT, id, me, { note: b.data.note });
        await audit(deps, staff, 'public_procurement.accept', id, {});
        return c.json(r);
      }
      if (action === 'reject' || action === 'decline') {
        const b = reasonBody.safeParse(body);
        if (!b.success) return c.json({ error: 'reason_required' }, 400);
        const state = (await db.query<{ state: string }>(`SELECT state FROM obs_records WHERE id = $1`, [id])).rows[0]!.state;
        const r = await moveRecord(db, PUBLIC_PROCUREMENT, id, state === 'published' ? 'unpublished' : 'rejected', me, b.data.reason);
        await closeHold(db, id, 'rejected', { name: me.name, id: me.staffId! }, b.data.reason);
        await audit(deps, staff, `public_procurement.${action}`, id, { reason: b.data.reason, was: state });
        return c.json({ ...r, was: state, correction_suggested: state === 'published' });
      }
      if (action === 'fix') {
        const b = z.object({ fields: z.record(z.string(), z.unknown()).default({}), sources: z.array(z.any()).optional(), claims: z.array(z.any()).optional(), note: z.string().max(1000).optional() }).strict().safeParse(body);
        if (!b.success) return c.json({ error: 'invalid' }, 400);
        await updateRecord(db, PUBLIC_PROCUREMENT, id, { fields: b.data.fields, sources: b.data.sources, claims: b.data.claims }, me, { note: b.data.note ?? 'Fixed in the owner\'s review.' });
        const st = (await db.query<{ state: string; approval_basis: string }>(`SELECT state, approval_basis FROM obs_records WHERE id = $1`, [id])).rows[0]!;
        const r = st.state === 'published' && st.approval_basis === 'owner_decision' ? await acceptOwnerDecisionRecord(db, PUBLIC_PROCUREMENT, id, me, { note: b.data.note ?? 'Fixed and accepted.' }) : { id, state: st.state };
        await audit(deps, staff, 'public_procurement.fix', id, { fields: Object.keys(b.data.fields) });
        return c.json(r);
      }
      if (action === 'approve') {
        const b = z.object({ acknowledge: z.boolean().optional(), note: z.string().max(1000).optional() }).strict().safeParse(body);
        if (!b.success) return c.json({ error: 'invalid' }, 400);
        const state = (await db.query<{ state: string }>(`SELECT state FROM obs_records WHERE id = $1`, [id])).rows[0]!.state;
        if (state === 'candidate') await submitRecord(db, PUBLIC_PROCUREMENT, id, me, b.data.note ?? null);
        const r = await publishRecord(db, PUBLIC_PROCUREMENT, id, me, { acknowledge: b.data.acknowledge, note: b.data.note ?? null });
        await closeHold(db, id, 'published', { name: me.name, id: me.staffId! }, b.data.note ?? null);
        await audit(deps, staff, 'public_procurement.approve', id, {});
        return c.json(r);
      }
      if (action === 'register') {
        const b = z.object({ register_entry_id: z.string().regex(/^AR-[0-9a-fA-F]+$/).nullable(), register_status: z.enum(['not_found', 'not_checked']).optional(), note: z.string().max(2000).optional() }).strict().safeParse(body);
        if (!b.success) return c.json({ error: 'invalid' }, 400);
        const reg = b.data.register_entry_id;
        if (reg && !(await db.query(`SELECT 1 FROM algo_systems WHERE id = $1`, [reg])).rows.length) return c.json({ error: 'register_entry_not_found' }, 400);
        await updateRecord(db, PUBLIC_PROCUREMENT, id, { fields: { register_entry_id: reg, register_status: reg ? 'linked' : b.data.register_status ?? 'not_checked', ...(b.data.note ? { register_note: b.data.note } : {}) } }, me,
          { note: reg ? `Linked to the Global Algorithm Register entry ${reg}.` : 'Register check recorded.' });
        if (reg) await db.query(`INSERT INTO obs_links (record_id, target_type, target_id, relation, basis, state, note, created_by, confirmed_by) VALUES ($1,'algo_systems',$2,'RELATES_TO','person','confirmed',$3,$4,$4)
          ON CONFLICT (record_id, target_type, target_id, relation) DO UPDATE SET state = 'confirmed', confirmed_by = EXCLUDED.confirmed_by`, [id, reg, 'Same system (owner\'s review).', me.name]);
        await audit(deps, staff, 'public_procurement.register', id, { register_entry_id: reg, status: reg ? 'linked' : b.data.register_status ?? 'not_checked' });
        return c.json({ id, register_entry_id: reg, register_status: reg ? 'linked' : b.data.register_status ?? 'not_checked' });
      }
      return c.json({ error: 'not_found' }, 404);
    } catch (e) { return fail(c, e); }
  });
  return app;
}
