// Update Approval Centre (aipolicy 2.0 Phase 4, WP4.4; brief Part VII 7.7; docs/AGENTS-AND-APPROVALS.md). Mounted at
// /admin/api/update-approvals. Route capability: reading dashboard:view, the batch decision dashboard:edit (every role
// with Home); what a person SEES and DECIDES is then limited by the existing queue routes themselves.
//
//   GET  /            everything awaiting a human decision, in one place, grouped by cycle (monthly update run) and by
//                     database, with counts and ages:
//                       * each database's Approvals list (GET /workspaces/:id/approvals): items a monthly update brought
//                         in, records sent to review, records held by the source check, correction requests;
//                       * the observatories (views): what waits in the database each one points to;
//                       * the owner's per-database decision of finished monthly update runs (GET /monthly-update/runs/:id);
//                       * news articles waiting for an editor (GET /news/articles);
//                       * aipolicy Monthly drafts (GET /newsletter/editions);
//                       * Knowledge Engine cross-database duplicate pairs (GET /knowledge/cross-duplicates);
//                       * AI outputs waiting for a person (GET /automation/ai/operations).
//   POST /batch       { decision: approve|reject, reason, items: [{ source, database?, id, kind?, run_id? }] }
//   GET  /batches     the recorded batches (ua_batches, migration 308), newest first
//
// NEVER A BYPASS. Every list is READ through the existing admin route with the person's own session, and every decision
// of a batch is a LOOP over the existing per-item decision route, again with the person's own session: that route's
// capability (permissions.ts), its module checks (publication checklist, monthly gate, the owner-only rule, the
// both-databases rule of the Knowledge Engine) and its activity-log line apply unchanged. A refusal of one item is
// reported for that item; the others go on. Items whose own screen must be used (a newsletter edition is read whole, a
// correction needs a written response, a Law & Standards proposal is approved against its official text, a held record
// is approved with its corrections) are never decided here: they are listed with a link. Nothing is published without
// a person's decision; this file publishes nothing itself.
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { can, type Capability } from './permissions.js';
import { databaseDefs } from './database-workspace.js';
import { INTEL_OBSERVATORIES } from '../modules/observatories/definitions.js';
import type { Forward } from './review.js';
import { areaOfDataset } from '../modules/dedup/decide.js';

type C = Context<AdminEnv>;
export const UA_SOURCES = ['database', 'held', 'cycle', 'news', 'newsletter', 'knowledge', 'ai_output'] as const;
export type UaSource = (typeof UA_SOURCES)[number];
export const SOURCE_LABEL: Record<UaSource, string> = { database: 'Database approvals', held: 'Held by a check', cycle: 'Monthly update: items per database not yet decided',
  news: 'aipolicy News articles', newsletter: 'aipolicy Monthly drafts', knowledge: 'Knowledge Engine: possible duplicates across databases', ai_output: 'AI outputs waiting for a person' };
export const BATCH_MAX = 100;
const RUN_DONE = ['completed', 'partial', 'failed', 'cancelled'];
const NEWSLETTER_WAITING = ['draft', 'data_check', 'quality_review', 'confidentiality_review', 'awaiting_approval'];
const SAFE_ID = /^[A-Za-z0-9:_.-]{1,80}$/;
const DAY = 86_400_000;

export interface UaItem {
  uid: string; source: UaSource; database: string | null; database_label: string | null; kind: string; id: string; title: string; state: string | null;
  created_at: string | null; age_days: number | null; run_id: number | null; link: string | null; batch: { approve: boolean; reject: boolean }; why_not_batch: string | null; detail?: string | null;
}

export function updateApprovalsAdmin(deps: Deps, forward: Forward) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const headers = (c: C, json = false) => ({ 'x-admin-request': '1', cookie: c.req.header('cookie') ?? '', ...(json ? { 'content-type': 'application/json' } : {}) });
  /** Reads an existing admin route as this person. A refusal (403/404) means: not part of this person's role. */
  const read = async (c: C, path: string) => {
    try {
      const res = await forward(path, { method: 'GET', headers: headers(c) });
      return { status: res.status, data: res.status === 200 ? await res.json().catch(() => null) as any : null };
    } catch (e) { return { status: 500, data: null, error: (e as Error).message }; }
  };
  const age = (at: string | null) => (at ? Math.max(0, Math.floor((Date.now() - new Date(at).getTime()) / DAY)) : null);

  app.get('/', async (c) => {
    const role = c.get('staff').accountRole as string;
    const names = new Map((await db.query<{ id: string; name: string }>(`SELECT id, name FROM ds_datasets`)).rows.map((r) => [r.id, r.name]));
    const label = (id: string | null) => (id ? names.get(id) ?? INTEL_OBSERVATORIES.find((o) => o.id === id)?.name ?? id : null);
    const items: UaItem[] = [];
    const sources: { key: string; label: string; status: 'ok' | 'not_in_your_role' | 'error'; count: number; note?: string }[] = [];
    const observatories: { id: string; label: string; waiting: number; points_to: string[]; link: string }[] = [];
    const push = (x: Omit<UaItem, 'uid' | 'age_days' | 'database_label'>) => items.push({ ...x, uid: `${x.source}:${x.database ?? ''}:${x.id}`, age_days: age(x.created_at), database_label: label(x.database) });

    // 1. Every database's own Approvals list (the observatories, as views, point to the database that decides).
    let dbOk = 0, dbRefused = 0;
    for (const d of databaseDefs().filter((x) => x.kind !== 'registry')) {
      const r = await read(c, `/workspaces/${encodeURIComponent(d.id)}/approvals`);
      if (r.status !== 200 || !r.data) { dbRefused++; continue; }
      dbOk++;
      if (d.kind === 'lens') {
        const pts = [...new Set((r.data.items as any[]).map((i) => String(i.link ?? '').split('/')[2]).filter((x): x is string => !!x))];
        observatories.push({ id: d.id, label: label(d.id)!, waiting: r.data.items.length, points_to: (pts.length ? pts : ['ai-models', 'research-publications']).map((x) => label(x)!), link: `#/db/${d.id}/approvals` });
        continue;
      }
      const decide = !!r.data.can?.decide;
      for (const x of r.data.items as any[]) {
        if (x.kind === 'held') {
          push({ source: 'held', database: d.id, kind: 'held', id: String(x.hold_id), title: x.title, state: x.reason ?? 'held', created_at: x.created_at, run_id: null, link: x.link ?? `#/db/${d.id}/approvals?kind=held`,
            batch: { approve: false, reject: !!r.data.can?.held }, why_not_batch: 'Approve a held record on its own screen, with the corrections the check proposes.', detail: x.reason });
        } else if (x.kind === 'correction') {
          push({ source: 'database', database: d.id, kind: 'correction', id: String(x.id), title: x.title, state: x.state, created_at: x.created_at, run_id: null, link: x.link,
            batch: { approve: false, reject: false }, why_not_batch: 'A correction request needs a written response on its own screen.' });
        } else {
          const screen = x.approve_in === 'screen';
          const verify = x.approve_in === 'verify';
          const ownerOnly = x.kind === 'update' && !r.data.can?.approve_updates;
          push({ source: 'database', database: d.id, kind: x.kind, id: String(x.id), title: x.title, state: x.state, created_at: x.created_at, run_id: x.run_id ?? null, link: x.link,
            batch: { approve: decide && !screen && !verify && !ownerOnly, reject: decide && !screen && !ownerOnly },
            why_not_batch: !decide ? 'Your role cannot decide in this database.' : screen ? 'Decided on its own screen.' : ownerOnly ? 'Items a monthly update brought in are approved by the owner (Super Administrator).'
              : verify ? 'A Law & Standards proposal is approved in “Proposals to verify”, one by one, against its official text (rejecting is possible here).' : null });
        }
      }
    }
    sources.push({ key: 'database', label: SOURCE_LABEL.database, status: dbOk ? 'ok' : 'not_in_your_role', count: items.filter((i) => i.source === 'database').length,
      ...(dbRefused && dbOk ? { note: `${dbRefused} database(s) are not part of your role.` } : {}) });
    sources.push({ key: 'held', label: SOURCE_LABEL.held, status: dbOk ? 'ok' : 'not_in_your_role', count: items.filter((i) => i.source === 'held').length });

    // 2. The owner's per-database decision of finished monthly update runs.
    // The approvals of a cycle are those of its monthly update run (docs/AUTOMATION.md §6: mb_cycles.mu_run_id → mu_runs →
    // mu_dataset_approvals); the decision itself stays the run's own route (POST /monthly-update/runs/:id/approvals/:dataset).
    const runs = (await db.query<any>(`SELECT id::int AS id, status, requested_at, finished_at FROM mu_runs ORDER BY id DESC LIMIT 6`)).rows;
    const runInfo = new Map<number, { id: number; status: string; requested_at: string | null; finished_at: string | null }>(runs.map((r) => [r.id, { id: r.id, status: r.status, requested_at: r.requested_at ? new Date(r.requested_at).toISOString() : null, finished_at: r.finished_at ? new Date(r.finished_at).toISOString() : null }]));
    // The monthly cycle (WP4.2, migration 297 mb_cycles) that started each run, when there is one: a run is labelled by its cycle.
    const cycles = new Map<number, { id: number; kind: string; period: string; status: string }>((await db.query<any>(`SELECT id::int AS id, kind, period, status, mu_run_id::int AS mu_run_id FROM mb_cycles WHERE mu_run_id IS NOT NULL ORDER BY id DESC LIMIT 24`)
      .catch(() => ({ rows: [] as any[] }))).rows.map((r) => [r.mu_run_id, { id: r.id, kind: r.kind, period: r.period, status: r.status }]));
    if (can(role, 'automation:view')) {
      let n = 0;
      for (const run of runs.filter((r) => RUN_DONE.includes(r.status))) {
        const r = await read(c, `/monthly-update/runs/${run.id}`);
        if (r.status !== 200 || !r.data) continue;
        for (const a of (r.data.approvals ?? []) as any[]) {
          if (a.decision || !a.waiting) continue;
          n++;
          push({ source: 'cycle', database: a.dataset, kind: 'cycle_database', id: a.dataset, title: `Monthly update #${run.id}: ${a.waiting} item(s) of ${label(a.dataset)} not yet decided`, state: 'waiting for the owner',
            created_at: runInfo.get(run.id)!.finished_at, run_id: run.id, link: `#/monthly-update/${run.id}`, batch: { approve: !!r.data.can_approve, reject: !!r.data.can_approve },
            why_not_batch: r.data.can_approve ? null : 'Only the owner (a Super Administrator) approves a monthly update per database.', detail: a.effect });
        }
      }
      sources.push({ key: 'cycle', label: SOURCE_LABEL.cycle, status: 'ok', count: n });
    } else sources.push({ key: 'cycle', label: SOURCE_LABEL.cycle, status: 'not_in_your_role', count: 0 });

    // 3. News articles waiting for an editor (Mode A, daily).
    {
      let ok = false, n = 0;
      for (const st of ['awaiting_verification', 'generated']) {
        const r = await read(c, `/news/articles?status=${st}`);
        if (r.status !== 200 || !r.data) continue;
        ok = true;
        for (const a of r.data.items as any[]) {
          n++;
          push({ source: 'news', database: null, kind: st, id: String(a.id), title: a.headline ?? '(no headline)', state: st.replace(/_/g, ' '), created_at: a.generated_at ?? a.updated_at, run_id: null, link: `#/aipolicy-news/articles/${a.id}`,
            batch: { approve: true, reject: true }, why_not_batch: null, detail: 'Approve = publish now through the newsroom\'s own checks (blocking checks and sources); reject = archive.' });
        }
      }
      sources.push({ key: 'news', label: SOURCE_LABEL.news, status: ok ? 'ok' : 'not_in_your_role', count: n });
    }

    // 4. aipolicy Monthly drafts (always decided on their own screen: an edition is read whole before it is approved).
    {
      const r = await read(c, '/newsletter/editions');
      let n = 0;
      if (r.status === 200 && r.data) for (const e of r.data.items as any[]) {
        if (!NEWSLETTER_WAITING.includes(e.status)) continue;
        n++;
        push({ source: 'newsletter', database: null, kind: 'edition', id: String(e.id), title: e.headline ?? `aipolicy Monthly ${e.period_start ?? ''}`.trim(), state: String(e.status).replace(/_/g, ' '), created_at: e.created_at, run_id: e.mu_run_id ?? null,
          link: `#/newsletter/${e.id}`, batch: { approve: false, reject: false }, why_not_batch: 'An edition is read whole, edited if needed and approved on its own screen; nothing is sent to subscribers until then.' });
      }
      sources.push({ key: 'newsletter', label: SOURCE_LABEL.newsletter, status: r.status === 200 ? 'ok' : 'not_in_your_role', count: n });
    }

    // 5. Knowledge Engine: possible duplicates across databases (never merged; "different" may be batched).
    {
      const r = await read(c, '/knowledge/cross-duplicates?state=open');
      let n = 0;
      if (r.status === 200 && r.data) for (const p of r.data.items as any[]) {
        n++;
        const both = can(role, `${areaOfDb(p.left_dataset)}:edit` as Capability) && can(role, `${areaOfDb(p.right_dataset)}:edit` as Capability);
        push({ source: 'knowledge', database: p.left_dataset, kind: 'cross_duplicate', id: String(p.id), title: `${p.left_title ?? p.left_id} ↔ ${p.right_title ?? p.right_id}`, state: `score ${p.score} (${p.band})`, created_at: p.first_seen_at, run_id: null,
          link: `#/knowledge-engine/cross/${p.id}`, batch: { approve: false, reject: both }, why_not_batch: both ? 'Marking two records as the same subject is decided one by one on the pair\'s screen; “reject” here records “different”.' : 'Deciding needs the edit right of both databases.',
          detail: `${label(p.left_dataset)} ↔ ${label(p.right_dataset)}` });
      }
      sources.push({ key: 'knowledge', label: SOURCE_LABEL.knowledge, status: r.status === 200 ? 'ok' : 'not_in_your_role', count: r.data?.total ?? n, ...(r.data && r.data.total > n ? { note: `The first ${n} of ${r.data.total} are listed; the rest are on the Knowledge Engine page.` } : {}) });
    }

    // 6. AI outputs waiting for a person (none while AI is paused).
    {
      const r = await read(c, '/automation/ai/operations?state=suggested&limit=200');
      let n = 0;
      if (r.status === 200 && r.data) for (const o of r.data.items as any[]) {
        n++;
        push({ source: 'ai_output', database: o.dataset ?? null, kind: o.task, id: String(o.id), title: `${o.task}${o.subject_type ? ` · ${o.subject_type} ${o.subject_id ?? ''}` : ''}${o.field ? ` · ${o.field}` : ''}`, state: 'suggested', created_at: o.created_at, run_id: null,
          link: `#/agents/${encodeURIComponent(o.task)}`, batch: { approve: true, reject: true }, why_not_batch: null, detail: 'Accepting an AI output does not change a record: the database\'s own reviewed flow does that.' });
      }
      sources.push({ key: 'ai_output', label: SOURCE_LABEL.ai_output, status: r.status === 200 ? 'ok' : 'not_in_your_role', count: n });
    }

    // Groups: by cycle (monthly update run; other pipelines by their own name) and by database.
    const cycleKey = (i: UaItem) => (i.run_id ? `run:${i.run_id}` : i.source === 'news' ? 'daily-news' : i.source === 'knowledge' ? 'knowledge-sync' : i.source === 'ai_output' ? 'ai-outputs' : i.source === 'newsletter' ? 'newsletter' : 'no-run');
    const cycleLabel = (k: string) => {
      if (k.startsWith('run:')) {
        const id = Number(k.slice(4)), r = runInfo.get(id), cy = cycles.get(id);
        const head = cy ? `${cy.kind === 'interim' ? 'Interim cycle' : 'Monthly cycle'} #${cy.id} (${cy.period}) — update #${id}` : `Monthly update #${id}`;
        return `${head}${r ? ` (${r.status}${r.finished_at ? `, finished ${r.finished_at.slice(0, 10)}` : ''})` : ''}`;
      }
      return { 'daily-news': 'Daily news (Mode A)', 'knowledge-sync': 'Knowledge Engine sync', 'ai-outputs': 'AI outputs', newsletter: 'aipolicy Monthly (not linked to a run)', 'no-run': 'Not from an update (sent to review, held by the source check or a correction)' }[k] ?? k;
    };
    const group = (key: (i: UaItem) => string, lbl: (k: string) => string) => [...new Set(items.map(key))].map((k) => {
      const xs = items.filter((i) => key(i) === k);
      const ages = xs.map((i) => i.age_days).filter((a): a is number => a != null);
      return { key: k, label: lbl(k), count: xs.length, oldest_days: ages.length ? Math.max(...ages) : null, batchable: xs.filter((i) => i.batch.approve || i.batch.reject).length,
        by_kind: Object.entries(xs.reduce((m, i) => ({ ...m, [i.source]: (m[i.source] ?? 0) + 1 }), {} as Record<string, number>)).map(([source, n]) => ({ source, label: SOURCE_LABEL[source as UaSource], n })) };
    }).sort((a, b) => b.count - a.count);
    const dbKey = (i: UaItem) => i.database ?? `source:${i.source}`;
    const byCycle = group(cycleKey, cycleLabel).map((g) => ({ ...g, run_id: g.key.startsWith('run:') ? Number(g.key.slice(4)) : null, cycle: g.key.startsWith('run:') ? cycles.get(Number(g.key.slice(4))) ?? null : null,
      link: g.key.startsWith('run:') ? `#/monthly-update/${g.key.slice(4)}` : null })).sort((a, b) => (a.key.startsWith('run:') === b.key.startsWith('run:') ? (b.key > a.key ? 1 : -1) : a.key.startsWith('run:') ? -1 : 1));
    const byDatabase = group(dbKey, (k) => (k.startsWith('source:') ? SOURCE_LABEL[k.slice(7) as UaSource] : label(k)!));
    const ages = items.map((i) => i.age_days).filter((a): a is number => a != null);
    return c.json({ live: true, generated_at: new Date().toISOString(), items, sources, observatories, groups: { byCycle, byDatabase },
      totals: { waiting: items.length, batchable: items.filter((i) => i.batch.approve || i.batch.reject).length, oldest_days: ages.length ? Math.max(...ages) : null, older_than_14_days: ages.filter((a) => a > 14).length },
      can: { decide: can(role, 'dashboard:edit') }, batch_max: BATCH_MAX,
      rules: ['Research records not yet decided go to the independent judges, who publish or reject each one with a reason (owner decision 17 of 8 Dec 2026); nothing here waits for you. If you decide items yourself, a batch is the same per-item decision, repeated: each item goes through its own database\'s approval route, with its checks and your permissions; refused items are listed with the reason.',
        'A batch needs a reason; it is recorded with every item and in the activity log.',
        'Newsletter editions, correction requests, held records (approval) and Law & Standards proposals (approval) are decided on their own screens.'] });
  });

  const batchBody = z.object({ decision: z.enum(['approve', 'reject']), reason: z.string().trim().min(3).max(1000),
    items: z.array(z.object({ source: z.enum(UA_SOURCES), database: z.string().regex(SAFE_ID).nullable().optional(), id: z.string().regex(SAFE_ID), kind: z.string().max(80).optional(),
      run_id: z.number().int().positive().nullable().optional() }).strict()).min(1).max(BATCH_MAX) }).strict();

  app.post('/batch', async (c) => {
    const b = batchBody.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', message: `Choose 1–${BATCH_MAX} items, a decision and write the reason (at least 3 characters).` }, 400);
    const { decision, reason, items } = b.data;
    const s = c.get('staff');
    const results: { source: UaSource; database: string | null; id: string; run_id: number | null; route: string | null; status: number | null; outcome: 'done' | 'refused' | 'failed' | 'not_batchable'; message: string | null }[] = [];
    const enc = encodeURIComponent;
    for (const x of items) {
      const database = x.database ?? null;
      const plan = ((): { path: string; body: unknown } | string => {
        switch (x.source) {
          case 'database':
            if (!database) return 'the database is not named';
            if (x.kind === 'correction') return 'a correction request is answered on its own screen';
            return { path: `/workspaces/${enc(database)}/approvals/decide`, body: { decision, reason, ...(decision === 'approve' ? { note: reason } : {}), items: [{ kind: x.run_id ? 'update' : 'review', id: x.id, run_id: x.run_id ?? null }] } };
          case 'held':
            if (decision === 'approve') return 'a held record is approved on its own screen, with the corrections the check proposes';
            if (!/^\d+$/.test(x.id)) return 'not a hold';
            return { path: `/held/${x.id}/reject`, body: { reason, keep: false } };
          case 'cycle':
            if (!database || !x.run_id) return 'the update and the database must be named';
            return { path: `/monthly-update/runs/${x.run_id}/approvals/${enc(database)}`, body: { decision: decision === 'approve' ? 'approve' : 'decline', note: reason } };
          case 'news':
            return { path: `/news/articles/${enc(x.id)}/${decision === 'approve' ? 'approve' : 'archive'}`, body: {} };
          case 'newsletter':
            return 'an edition is read whole and approved on its own screen';
          case 'knowledge':
            if (decision === 'approve') return 'marking two records as the same subject is decided on the pair\'s screen';
            if (!/^\d+$/.test(x.id)) return 'not a pair';
            return { path: `/knowledge/cross-duplicates/${x.id}/decide`, body: { decision: 'different', reason } };
          case 'ai_output':
            if (!/^\d+$/.test(x.id)) return 'not an AI output';
            return { path: `/automation/ai/operations/${x.id}/decision`, body: { decision: decision === 'approve' ? 'accepted' : 'rejected', note: reason } };
        }
      })();
      if (typeof plan === 'string') { results.push({ source: x.source, database, id: x.id, run_id: x.run_id ?? null, route: null, status: null, outcome: 'not_batchable', message: plan }); continue; }
      let status = 0, answer: any = null;
      try {
        const res = await forward(plan.path, { method: 'POST', headers: headers(c, true), body: JSON.stringify(plan.body) });
        status = res.status; answer = await res.json().catch(() => null);
      } catch (e) { status = 500; answer = { error: (e as Error).message.slice(0, 200) }; }
      let outcome: 'done' | 'refused' | 'failed' = status >= 200 && status < 300 ? 'done' : status >= 500 ? 'failed' : 'refused';
      let message: string | null = outcome === 'done' ? null : String(answer?.message ?? answer?.error ?? `answered ${status}`).slice(0, 300);
      // The database Approvals route answers 200 with per-item lists: an item in `refused` was refused by its checks.
      if (outcome === 'done' && x.source === 'database' && Array.isArray(answer?.refused)) {
        const ref = answer.refused.find((r: any) => String(r.id) === x.id);
        if (ref) { outcome = 'refused'; message = String(ref.reason ?? 'refused').slice(0, 300); }
        else if (![...(answer.published ?? []), ...(answer.rejected ?? []), ...(answer.released ?? [])].map(String).includes(x.id)) { outcome = 'refused'; message = 'not decided by the database (it may have been decided already)'; }
      }
      results.push({ source: x.source, database, id: x.id, run_id: x.run_id ?? null, route: plan.path, status, outcome, message });
    }
    const done = results.filter((r) => r.outcome === 'done').length;
    const batch = await db.transaction(async (tx) => {
      const id = (await tx.query<{ id: string }>(`INSERT INTO ua_batches (decision, reason, decided_by, decided_by_id, items, done, refused) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [decision, reason, s.name, s.id ?? null, results.length, done, results.length - done])).rows[0]!.id;
      for (const r of results) await tx.query(`INSERT INTO ua_batch_items (batch_id, source, database, item_id, run_id, route, status, outcome, message) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [id, r.source, r.database, r.id, r.run_id, r.route, r.status, r.outcome, r.message]);
      return id;
    });
    await audit(deps, s, `${decision === 'approve' ? 'approved' : 'rejected'} items in a batch (Update Approval Centre)`, batch,
      { reason: reason.slice(0, 300), items: results.length, done, refused: results.length - done, sources: [...new Set(results.map((r) => r.source))] });
    return c.json({ ok: done === results.length, batch, done, refused: results.length - done, results });
  });

  app.get('/batches', async (c) => {
    const rows = (await db.query<any>(`SELECT b.id, b.decision, b.reason, b.decided_by, b.items, b.done, b.refused, b.created_at,
        coalesce((SELECT jsonb_agg(jsonb_build_object('source', i.source, 'database', i.database, 'id', i.item_id, 'run_id', i.run_id, 'outcome', i.outcome, 'message', i.message) ORDER BY i.id) FROM ua_batch_items i WHERE i.batch_id = b.id), '[]'::jsonb) AS results
      FROM ua_batches b ORDER BY b.created_at DESC LIMIT 30`)).rows;
    // Only batches of the person's own decisions unless they can see the activity log (the batches name items of many areas).
    const all = can(c.get('staff').accountRole, 'activity:view');
    return c.json({ items: rows.filter((r) => all || r.decided_by === c.get('staff').name).map((r) => ({ ...r, created_at: new Date(r.created_at).toISOString() })) });
  });

  return app;
}

/** The admin area of a database: the Knowledge Engine's own rule (admin/knowledge.ts), both databases' edit right decides a pair. */
const areaOfDb = (d: string) => (d === 'governance-implementation' ? 'observatories' : areaOfDataset(d));
