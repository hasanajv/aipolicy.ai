// The owner's daily work in one database (owner, 25 Nov 2026: "I really need the panel … to show me separate sections
// for each dataset, approvals, updates, rejections, etc. … I need to fully fully update these datasets whenever I want";
// docs/ADMIN-CONTROL-CENTRE.md §13). Mounted at /admin/api/workspaces next to database-workspace.ts, so it sits under
// the same ROUTE_CAPABILITIES row (datasets:view to read, datasets:edit to write) and, inside, the database's own area;
// starting an update needs automation:edit (its own row in permissions.ts).
//
//   GET  /workspaces/:id/approvals           ONE list of what waits for a person in this database: items a monthly update
//                                            brought in (waiting for the owner), records held by the source check,
//                                            records waiting for review, correction requests — each with its actions
//   POST /workspaces/:id/approvals/decide    { decision: approve|reject, items: [{ kind, id, run_id? }], reason?, note? }
//                                            kind "update": the owner's item approval (jobs/monthly-update-approve.ts
//                                            decideItems, migration 264); kind "review": the database's own publication
//                                            path (observatory submit + publish / reject; Governance confirm / reject;
//                                            Law & Standards: reject here, approve in Verify). Held records and corrections
//                                            keep their own endpoints (/held, /corrections), which the screen calls.
//   GET  /workspaces/:id/rejected            everything rejected, unpublished (withdrawn) or declined, with the reason
//   POST /workspaces/:id/rejected/reopen     { id, reason } an observatory record back to review (moveRecord in_review)
//   POST /workspaces/:id/update-run          start an update of THIS database only (jobs/monthly-update.ts startRun with
//                                            the dataset filter); its results wait in Approvals
//
// Nothing here publishes by itself: every approval goes through the database's publication function, its checklist and
// the monthly gate; every action is in the activity log.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { can, type Capability } from './permissions.js';
import { databaseDefs } from './database-workspace.js';
import { observatory } from '../modules/observatory/registry.js';
import { moveRecord, publishRecord, submitRecord, ObservatoryError } from '../modules/observatory/store.js';
import { decideObservation, GovError } from '../modules/datasets/governance-implementation/store.js';
import { GATED_DATASETS } from '../modules/publishing/monthly-gate.js';
import { decideItems, ApprovalError } from '../jobs/monthly-update-approve.js';
import { rejectProposal } from '../intel/records.js';
import { openRun, startRun, RUN_DATASETS } from '../jobs/monthly-update.js';
import { intelObservatory } from '../modules/observatories/definitions.js';
import { product, trackerDatasets } from '../modules/observatories/trackers/registry.js';
import { baseSql } from '../modules/observatories/trackers/query.js';

type Db = Deps['db'];
const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());
const LIMIT = 300;
const OPEN_CORRECTIONS = `('received','in_review','needs_information')`;

interface RunWindow { id: number; from: number; to: number | null; scope: string[] | null; approved: boolean }
/** The runs that may still hold items of a database (the monthly gate's rule, in memory for a list). */
async function runWindows(db: Db, dataset: string): Promise<{ runs: RunWindow[]; itemDecisions: Set<string> }> {
  const rows = (await db.query<any>(`SELECT r.id::int AS id, r.requested_at, r.finished_at, r.options,
      EXISTS (SELECT 1 FROM mu_dataset_approvals a WHERE a.run_id = r.id AND a.dataset = $1 AND a.decision = 'approved') AS approved FROM mu_runs r ORDER BY r.requested_at DESC LIMIT 60`, [dataset])).rows;
  const items = (await db.query<{ k: string }>(`SELECT run_id::text || ':' || item_id AS k FROM mu_item_approvals WHERE dataset = $1`, [dataset])).rows.map((r) => r.k);
  return { runs: rows.map((r) => ({ id: r.id, from: new Date(r.requested_at).getTime(), to: r.finished_at ? new Date(r.finished_at).getTime() : null, scope: Array.isArray(r.options?.datasets) ? r.options.datasets : null, approved: r.approved })), itemDecisions: new Set(items) };
}
/** The run an item waits for: its run STAMP (migration 358), unless the run or the item is approved; else null. */
function waitingRun(w: { runs: RunWindow[]; itemDecisions: Set<string> }, _dataset: string, runId: unknown, id: string) {
  if (runId == null) return null;
  const r = w.runs.find((x) => x.id === Number(runId));
  if (r ? r.approved : false) return null;
  if (w.itemDecisions.has(`${Number(runId)}:${id}`)) return null;
  return { id: Number(runId), finished: r ? r.to != null : true };
}

export function databaseApprovalsAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const defOf = (c: any) => {
    const d = databaseDefs().find((x) => x.id === c.req.param('id'));
    return d && d.kind !== 'registry' && can(c.get('staff').accountRole, `${d.area}:view` as Capability) ? d : null;
  };
  const who = (c: any) => { const s = c.get('staff'); return { id: s.id as string, name: s.name as string, role: s.accountRole as string }; };

  // ---------------------------------------------------------------- approvals
  app.get('/:id/approvals', async (c) => {
    const d = defOf(c);
    if (!d) return c.json({ error: 'not_found' }, 404);
    const role = c.get('staff').accountRole as string;
    const gated = (GATED_DATASETS as readonly string[]).includes(d.id);
    const w = gated ? await runWindows(db, d.id) : { runs: [], itemDecisions: new Set<string>() };
    const holds = new Map((await db.query<any>(`SELECT id::int AS id, subject_id, reason, check_name FROM pub_holds WHERE dataset = $1 AND state = 'held'`, [d.id])).rows.map((h) => [h.subject_id, h]));
    const items: any[] = [];
    const push = (x: any) => items.push(x);
    let totals: Record<string, number> = {};
    if (d.kind === 'observatory') {
      const o = observatory(d.id)!;
      const rows = (await db.query<any>(`SELECT id, title, country, state, created_at, updated_at, created_by, run_id FROM obs_records WHERE dataset = $1 AND state IN ('candidate','in_review') ORDER BY created_at DESC, id LIMIT ${LIMIT}`, [d.id])).rows;
      for (const r of rows) {
        const h = holds.get(r.id);
        const run = h ? null : waitingRun(w, d.id, r.run_id, r.id);
        push({ kind: h ? 'held' : run ? 'update' : 'review', id: r.id, title: r.title, country: r.country, state: r.state, created_at: iso(r.created_at), source: r.created_by,
          run_id: run?.id ?? null, run_finished: run?.finished ?? null, hold_id: h?.id ?? null, reason: h ? `${h.check_name}: ${h.reason}` : null,
          link: `#/observatory/${o.slug}/record/${r.id}`, edit_link: `#/observatory/${o.slug}/record/${r.id}` });
      }
      totals = Object.fromEntries((await db.query<any>(`SELECT state, count(*)::int AS n FROM obs_records WHERE dataset = $1 AND state IN ('candidate','in_review') GROUP BY 1`, [d.id])).rows.map((r) => [r.state, r.n]));
    } else if (d.kind === 'governance') {
      const rows = (await db.query<any>(`SELECT o.id::text AS id, o.jurisdiction, o.period, o.created_at, o.origin, o.run_id, i.name FROM gov_observations o JOIN gov_indicators i ON i.id = o.indicator_id WHERE o.review_state = 'proposed' ORDER BY o.created_at DESC, o.id LIMIT ${LIMIT}`)).rows;
      for (const r of rows) {
        const h = holds.get(r.id);
        const run = h ? null : waitingRun(w, d.id, r.run_id, r.id);
        push({ kind: h ? 'held' : run ? 'update' : 'review', id: r.id, title: `${r.name} — ${r.jurisdiction}, ${r.period}`, country: r.jurisdiction, state: 'proposed', created_at: iso(r.created_at), source: r.origin,
          run_id: run?.id ?? null, run_finished: run?.finished ?? null, hold_id: h?.id ?? null, reason: h ? `${h.check_name}: ${h.reason}` : null, link: `#/governance?observation=${r.id}`, edit_link: `#/governance?observation=${r.id}` });
      }
    } else if (d.kind === 'lens') {
      // An observatory's tracker items (owner decision of 1 Dec 2026): its models, papers and developments waiting for a
      // person, listed per tracker and decided HERE through their record database's own path (checklist, monthly gate).
      const lens = intelObservatory(d.id)!;
      const windows = new Map<string, Awaited<ReturnType<typeof runWindows>>>();
      // view trackers read a database (migration 355): their items are reviewed in that database, not here
      for (const t of (product(lens.slug)?.trackers ?? []).filter((x) => x.view !== 'profiles' && !x.fromView)) {
        if (!windows.has(t.dataset)) windows.set(t.dataset, await runWindows(db, t.dataset));
        const def = observatory(t.dataset)!;
        for (const r of (await db.query<any>(`SELECT o.id, o.title, o.country, o.state, o.created_at, o.created_by, o.run_id ${baseSql(t, 'review')} ORDER BY o.created_at DESC, o.id LIMIT ${LIMIT}`)).rows) {
          if (items.some((i) => i.id === r.id)) continue;
          const h = holds.get(r.id);
          const run = h ? null : waitingRun(windows.get(t.dataset)!, t.dataset, r.run_id, r.id);
          push({ kind: h ? 'held' : run ? 'update' : 'review', id: r.id, title: r.title, country: r.country, state: r.state, created_at: iso(r.created_at), source: r.created_by,
            dataset: t.dataset, tracker: t.key, tracker_label: t.label, run_id: run?.id ?? null, run_finished: run?.finished ?? null, hold_id: h?.id ?? null, reason: h ? `${h.check_name}: ${h.reason}` : null,
            link: `#/observatory/${def.slug}/record/${r.id}`, edit_link: `#/observatory/${def.slug}/record/${r.id}` });
        }
      }
    } else if (d.id === 'law-and-standards') {
      const rows = (await db.query<any>(`SELECT id::text AS id, title, country, action, status, created_at, run_id FROM intel_proposals WHERE status IN ('pending','needs_research') ORDER BY created_at DESC, id LIMIT ${LIMIT}`)).rows;
      for (const r of rows) {
        const run = waitingRun(w, d.id, r.run_id, r.id);
        push({ kind: run ? 'update' : 'review', id: r.id, title: r.title || '(untitled proposal)', country: r.country, state: r.status, created_at: iso(r.created_at), source: r.action === 'create' ? 'new record proposed' : 'change proposed',
          run_id: run?.id ?? null, run_finished: run?.finished ?? null, link: `#/hub/verify/${r.id}`, edit_link: `#/hub/verify/${r.id}`, approve_in: 'verify' });
      }
    } else if (d.id === 'incident-map') {
      for (const r of (await db.query<any>(`SELECT id::text AS id, title, publisher, fetched_at FROM im_candidates WHERE state = 'new' ORDER BY fetched_at DESC LIMIT ${LIMIT}`)).rows)
        push({ kind: 'review', id: `candidate:${r.id}`, title: r.title, country: null, state: 'new from a feed', created_at: iso(r.fetched_at), source: r.publisher, link: '#/incident-map/candidates', edit_link: '#/incident-map/candidates', approve_in: 'screen' });
      for (const r of (await db.query<any>(`SELECT id, title, country, state, coalesce(edited_at, imported_at, published_at) AS updated_at FROM im_cases WHERE state IN ('candidate','in_review') ORDER BY 5 DESC NULLS LAST LIMIT ${LIMIT}`)).rows)
        push({ kind: 'review', id: r.id, title: r.title, country: r.country, state: r.state.replace('_', ' '), created_at: iso(r.updated_at), source: 'case', link: `#/incident-map/cases/${r.id}`, edit_link: `#/incident-map/cases/${r.id}`, approve_in: 'screen' });
    } else if (d.id === 'algorithm-register') {
      const codes = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM algo_systems WHERE hidden_at IS NULL AND withdrawn_at IS NULL`)).rows[0]!.n;
      push({ kind: 'review', id: 'register-refresh', title: 'Apply the refresh of the official registers (compared by the last update)', country: null, state: 'waiting for a person', created_at: null, source: `${codes} entries listed now`, link: '#/databases', edit_link: '#/databases', approve_in: 'screen' });
      push({ kind: 'review', id: 'register-codes', title: 'Codes assigned by the keyword rules, to check', country: null, state: 'to check', created_at: null, source: 'keyword rules', link: '#/hub/register-codes', edit_link: '#/hub/register-codes', approve_in: 'screen' });
    }
    for (const r of (await db.query<any>(`SELECT id::text AS id, subject_title, kind, status, created_at AS received_at FROM corr_requests WHERE dataset = $1 AND status IN ${OPEN_CORRECTIONS} ORDER BY created_at DESC LIMIT 100`, [d.id])).rows)
      push({ kind: 'correction', id: r.id, title: r.subject_title, country: null, state: String(r.status).replace(/_/g, ' '), created_at: iso(r.received_at), source: r.kind ? `${String(r.kind).replace(/_/g, ' ')} request` : 'correction request', link: `#/corrections/${r.id}`, edit_link: `#/corrections/${r.id}`, approve_in: 'screen' });
    const counts = { update: 0, held: 0, review: 0, correction: 0 } as Record<string, number>;
    for (const x of items) counts[x.kind] = (counts[x.kind] ?? 0) + 1;
    const editCap = `${d.area}:edit` as Capability;
    return c.json({ dataset: d.id, gated, items, counts, totals, limit: LIMIT,
      can: { decide: can(role, editCap), approve_updates: role === 'super_admin', held: can(role, 'observatories:edit') },
      explain: gated ? 'What is not yet decided in this database: items an update brought in, records held by a check and records sent to review by hand. The independent judges decide them (owner decision 17 of 8 Dec 2026), so nothing here waits for you. You may still decide an item: approving publishes it through the database’s own checklist, as your approval; rejecting needs a reason.'
        : d.id === 'incident-map' ? 'New candidates from the feeds and cases in review. The independent judges decide them case by case (owner decision 17 of 8 Dec 2026), so nothing here waits for you; a case names real organisations and never a private individual. You may still open one and decide it.'
          : d.id === 'algorithm-register' ? 'The Register is updated by applying the refresh of the official registers, and its codes are checked one by one.'
            : d.kind === 'lens' ? 'What this observatory\'s trackers collected and what waits for a person, per tracker. Approve or reject here (a rejection needs a reason): each item goes through its record type\'s own checklist and, for items of a monthly update, your approval of that update.' : 'What waits for a person in this database.' });
  });

  const decideBody = z.object({ decision: z.enum(['approve', 'reject']), reason: z.string().trim().max(1000).optional(), note: z.string().trim().max(1000).optional(),
    items: z.array(z.object({ kind: z.enum(['update', 'review']), id: z.string().min(1).max(80), run_id: z.number().int().positive().nullable().optional(),
      dataset: z.string().max(60).optional() })).min(1).max(300) }).strict();
  app.post('/:id/approvals/decide', async (c) => {
    const d = defOf(c);
    if (!d) return c.json({ error: 'not_found' }, 404);
    const b = decideBody.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const s = who(c);
    if (!can(s.role, `${d.area}:edit` as Capability)) return c.json({ error: 'not_allowed' }, 403);
    const reason = b.data.reason?.trim() || null;
    if (b.data.decision === 'reject' && !(reason && reason.length >= 3)) return c.json({ error: 'reason_required', message: 'Write the reason for the rejection (it is kept with the record).' }, 400);
    const out = { published: [] as string[], rejected: [] as string[], released: [] as string[], refused: [] as { id: string; reason: string }[] };
    // One database's items through its own path (an observatory's tracker items are decided in their record database:
    // the same functions, checklist and monthly gate; owner decision of 1 Dec 2026).
    const decideIn = async (d: NonNullable<ReturnType<typeof defOf>>, items: typeof b.data.items) => {
      // items a monthly update brought in: the owner's item decision, per run
      const byRun = new Map<number, string[]>();
      for (const x of items.filter((i) => i.kind === 'update')) {
        if (!x.run_id) { out.refused.push({ id: x.id, reason: 'the update is not named' }); continue; }
        byRun.set(x.run_id, [...(byRun.get(x.run_id) ?? []), x.id]);
      }
      for (const [run, ids] of byRun) {
        try {
          const r = await decideItems(db, run, d.id, ids, b.data.decision, s, b.data.decision === 'reject' ? reason : b.data.note?.trim() || null);
          out.published.push(...r.published); out.rejected.push(...r.rejected); out.released.push(...r.released); out.refused.push(...r.refused);
        } catch (e) {
          if (e instanceof ApprovalError) { for (const id of ids) out.refused.push({ id, reason: e.message }); continue; }
          throw e;
        }
      }
      // records waiting for review (not from an update): the database's own path
      const actor = { name: s.name, kind: 'person' as const, staffId: s.id };
      for (const x of items.filter((i) => i.kind === 'review')) {
        try {
          if (d.kind === 'observatory') {
            const o = observatory(d.id)!;
            const st = (await db.query<{ state: string }>(`SELECT state FROM obs_records WHERE id = $1 AND dataset = $2`, [x.id, d.id])).rows[0]?.state;
            if (!st) { out.refused.push({ id: x.id, reason: 'not found in this database' }); continue; }
            if (b.data.decision === 'reject') { await moveRecord(db, o, x.id, 'rejected', actor, reason); out.rejected.push(x.id); continue; }
            if (st === 'candidate') await submitRecord(db, o, x.id, actor, b.data.note ?? null);
            await publishRecord(db, o, x.id, actor, { acknowledge: true, note: b.data.note ?? null });
            out.published.push(x.id);
          } else if (d.kind === 'governance') {
            await decideObservation(db, Number(x.id), { decision: b.data.decision === 'approve' ? 'confirm' : 'reject', note: b.data.decision === 'approve' ? (b.data.note ?? 'Approved in the database’s Approvals list.') : reason! }, { name: s.name, staffId: s.id, role: s.role });
            (b.data.decision === 'approve' ? out.published : out.rejected).push(x.id);
          } else if (d.id === 'law-and-standards') {
            if (b.data.decision === 'approve') { out.refused.push({ id: x.id, reason: 'a Law & Standards proposal is approved in “Proposals to verify”, one by one, against its official text' }); continue; }
            await rejectProposal(db, x.id, s.name, reason!, 'rejected'); out.rejected.push(x.id);
          } else out.refused.push({ id: x.id, reason: 'decided on its own screen' });
        } catch (e) {
          const extra = e instanceof ObservatoryError ? ((e.extra.open as string[] | undefined)?.join('; ') ?? (e.extra.message as string | undefined)) : e instanceof GovError ? e.code : null;
          out.refused.push({ id: x.id, reason: (extra || (e as Error).message).slice(0, 300) });
        }
      }
    };
    if (d.kind === 'lens') {
      const lens = intelObservatory(d.id)!;
      const allowed = trackerDatasets(lens.slug);
      const groups = new Map<string, typeof b.data.items>();
      for (const x of b.data.items) {
        if (!x.dataset || !allowed.includes(x.dataset)) { out.refused.push({ id: x.id, reason: 'not an item of this observatory\'s trackers' }); continue; }
        groups.set(x.dataset, [...(groups.get(x.dataset) ?? []), x]);
      }
      for (const [ds, items] of groups) await decideIn(databaseDefs().find((y) => y.id === ds)!, items);
    } else await decideIn(d, b.data.items);
    await audit(deps, c.get('staff'), b.data.decision === 'approve' ? `approved items in the Approvals list (${d.id})` : `rejected items in the Approvals list (${d.id})`, d.id,
      { published: out.published.length, rejected: out.rejected.length, released: out.released.length, refused: out.refused.length, ...(reason ? { reason: reason.slice(0, 300) } : {}) });
    return c.json({ ok: true, ...out });
  });

  // ---------------------------------------------------------------- rejected and withdrawn
  app.get('/:id/rejected', async (c) => {
    const d = defOf(c);
    if (!d) return c.json({ error: 'not_found' }, 404);
    const items: any[] = [];
    if (d.kind === 'observatory') {
      const o = observatory(d.id)!;
      for (const r of (await db.query<any>(`SELECT id, title, country, state, state_reason, updated_at FROM obs_records WHERE dataset = $1 AND state IN ('rejected','unpublished','archived') ORDER BY updated_at DESC LIMIT ${LIMIT}`, [d.id])).rows)
        items.push({ id: r.id, title: r.title, country: r.country, kind: r.state === 'unpublished' ? 'withdrawn' : r.state, reason: r.state_reason, at: iso(r.updated_at), link: `#/observatory/${o.slug}/record/${r.id}`, reopen: r.state !== 'archived' });
    } else if (d.kind === 'governance') {
      for (const r of (await db.query<any>(`SELECT o.id::text AS id, o.jurisdiction, o.period, o.review_state, o.decision_note, o.updated_at AS at, i.name FROM gov_observations o JOIN gov_indicators i ON i.id = o.indicator_id
          WHERE o.review_state IN ('rejected','withdrawn') ORDER BY o.updated_at DESC LIMIT ${LIMIT}`)).rows)
        items.push({ id: r.id, title: `${r.name} — ${r.jurisdiction}, ${r.period}`, country: r.jurisdiction, kind: r.review_state, reason: r.decision_note, at: iso(r.at), link: `#/governance?observation=${r.id}`, reopen: false });
    } else if (d.id === 'law-and-standards') {
      for (const r of (await db.query<any>(`SELECT id::text AS id, title, country, decision_note, decided_at FROM intel_proposals WHERE status = 'rejected' ORDER BY decided_at DESC NULLS LAST LIMIT ${LIMIT}`)).rows)
        items.push({ id: r.id, title: r.title || '(untitled proposal)', country: r.country, kind: 'rejected proposal', reason: r.decision_note, at: iso(r.decided_at), link: `#/hub/verify/${r.id}`, reopen: false });
      for (const r of (await db.query<any>(`SELECT id::text AS id, title, country, state, updated_at FROM intel_records WHERE state IN ('rejected','archived') AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT ${LIMIT}`)).rows)
        items.push({ id: r.id, title: r.title, country: r.country, kind: r.state === 'archived' ? 'withdrawn' : 'rejected', reason: null, at: iso(r.updated_at), link: `#/hub/records/${r.id}`, reopen: false });
    } else if (d.id === 'incident-map') {
      for (const r of (await db.query<any>(`SELECT id, title, country, state, state_reason, coalesce(edited_at, imported_at, published_at) AS updated_at FROM im_cases WHERE state IN ('rejected','unpublished') ORDER BY 6 DESC NULLS LAST LIMIT ${LIMIT}`)).rows)
        items.push({ id: r.id, title: r.title, country: r.country, kind: r.state === 'unpublished' ? 'withdrawn' : 'rejected', reason: r.state_reason, at: iso(r.updated_at), link: `#/incident-map/cases/${r.id}`, reopen: false });
      for (const r of (await db.query<any>(`SELECT id::text AS id, title, decided_by, decided_at FROM im_candidates WHERE state = 'dismissed' ORDER BY decided_at DESC NULLS LAST LIMIT 100`)).rows)
        items.push({ id: `candidate:${r.id}`, title: r.title, country: null, kind: 'dismissed candidate', reason: r.decided_by ? `dismissed by ${r.decided_by}` : null, at: iso(r.decided_at), link: '#/incident-map/candidates', reopen: false });
    } else if (d.id === 'algorithm-register') {
      for (const r of (await db.query<any>(`SELECT id::text AS id, coalesce(name_en, name_original) AS name, jurisdiction AS country, hidden_reason, hidden_at, withdrawn_at FROM algo_systems WHERE hidden_at IS NOT NULL OR withdrawn_at IS NOT NULL ORDER BY coalesce(hidden_at, withdrawn_at) DESC LIMIT ${LIMIT}`)).rows)
        items.push({ id: r.id, title: r.name, country: r.country, kind: r.hidden_at ? 'hidden by a person' : 'withdrawn by its register', reason: r.hidden_reason ?? null, at: iso(r.hidden_at ?? r.withdrawn_at), link: '#/hub/register', reopen: false });
    }
    for (const r of (await db.query<any>(`SELECT id::int AS id, subject_id, title, reason, decided_by, decided_at FROM pub_holds WHERE dataset = $1 AND state = 'rejected' ORDER BY decided_at DESC NULLS LAST LIMIT 100`, [d.id])).rows)
      if (!items.some((x) => x.id === r.subject_id)) items.push({ id: r.subject_id, title: r.title, country: null, kind: 'held, then rejected', reason: r.reason, at: iso(r.decided_at), link: null, reopen: false });
    for (const r of (await db.query<any>(`SELECT id::text AS id, subject_title, status, decision_reason, decided_at FROM corr_requests WHERE dataset = $1 AND status IN ('rejected','declined','duplicate','spam','withdrawn') ORDER BY decided_at DESC NULLS LAST LIMIT 100`, [d.id])).rows)
      items.push({ id: `correction:${r.id}`, title: r.subject_title, country: null, kind: `correction ${r.status}`, reason: r.decision_reason, at: iso(r.decided_at), link: `#/corrections/${r.id}`, reopen: false });
    const counts: Record<string, number> = {};
    for (const x of items) counts[x.kind] = (counts[x.kind] ?? 0) + 1;
    return c.json({ dataset: d.id, items, counts, can: { reopen: d.kind === 'observatory' && can(c.get('staff').accountRole, `${d.area}:edit` as Capability) },
      explain: 'Everything rejected, taken off the public site (withdrawn) or declined in this database, newest first, with the reason given. Reopening sends a record back to review; nothing is published by reopening.' });
  });

  app.post('/:id/rejected/reopen', async (c) => {
    const d = defOf(c);
    if (!d) return c.json({ error: 'not_found' }, 404);
    if (d.kind !== 'observatory') return c.json({ error: 'not_supported', message: 'Reopen it from its own screen.' }, 400);
    const b = z.object({ id: z.string().min(1).max(40), reason: z.string().trim().min(3).max(500) }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'reason_required' }, 400);
    const s = who(c);
    if (!can(s.role, `${d.area}:edit` as Capability)) return c.json({ error: 'not_allowed' }, 403);
    const o = observatory(d.id)!;
    if (!(await db.query(`SELECT 1 FROM obs_records WHERE id = $1 AND dataset = $2`, [b.data.id, d.id])).rows.length) return c.json({ error: 'not_found' }, 404);
    try { await moveRecord(db, o, b.data.id, 'in_review', { name: s.name, kind: 'person', staffId: s.id }, b.data.reason); }
    catch (e) { if (e instanceof ObservatoryError) return c.json({ error: e.code, ...e.extra }, e.status as 409); throw e; }
    await audit(deps, c.get('staff'), `reopened a record (${d.id})`, b.data.id, { reason: b.data.reason });
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------- update this database now
  app.post('/:id/update-run', async (c) => {
    const d = defOf(c);
    if (!d) return c.json({ error: 'not_found' }, 404);
    if (!(RUN_DATASETS as readonly string[]).includes(d.id)) return c.json({ error: 'not_supported', message: 'This database collects nothing: there is nothing to update.' }, 400);
    if ((await db.query(`SELECT 1 FROM ds_datasets WHERE id = $1 AND status = 'retired'`, [d.id])).rows.length) return c.json({ error: 'retired', message: 'This database is retired: nothing is collected.' }, 400);
    const s = c.get('staff');
    const open = await openRun(db);
    if (open) return c.json({ created: false, run: { id: open.id, status: open.status, datasets: open.options?.datasets ?? null, link: `#/monthly-update/${open.id}` },
      message: `Update #${open.id} is ${open.status}. One update runs at a time: this one can start when it has finished.` }, 200);
    const r = await startRun(db, { by: s.name, byId: s.id, startPaused: !!deps.cfg.ai.startPaused, datasets: [d.id] });
    if (r.created) await audit(deps, s, 'started an update of one database', `run ${r.run.id}: ${d.id}`, { datasets: [d.id] });
    return c.json({ created: r.created, run: { id: r.run.id, status: r.run.status, datasets: r.run.options?.datasets ?? null, link: `#/monthly-update/${r.run.id}` },
      message: r.created ? 'The update is queued: the worker starts it within a minute. Its results will wait in Approvals.' : `Update #${r.run.id} is already ${r.run.status}.` }, r.created ? 201 : 200);
  });
  return app;
}
