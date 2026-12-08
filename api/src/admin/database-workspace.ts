// The per-database workspace (owner, 25 Nov 2026: "space to manage separately each feature, each database separately";
// docs/ADMIN-CONTROL-CENTRE.md §12). Each database's menu item opens one workspace with tabs; most tabs reuse the
// existing screens and endpoints (records, held records /held, sources /source-health, fields /datasets/fields,
// corrections /corrections, the monthly approval /monthly-update/runs/:id/approvals/:dataset). This file adds only what
// was missing, mounted at /admin/api/workspaces next to M6.3 (admin/workspaces.ts), so it sits under the same
// ROUTE_CAPABILITIES row (datasets:view to read, datasets:edit to write) and, inside, the dataset's own area:
//
//   GET  /workspaces/:id/summary        live counts: published, held, candidates, in review, open review tasks and
//                                       corrections, last change, and the monthly update (open run, last run with this
//                                       database's decision and the items waiting, when it is due, the schedule)
//   GET  /workspaces/:id/monthly        this database in the recent monthly updates: the run's report row for it, the
//                                       items waiting for the owner's approval and the decision (approve with the
//                                       existing POST /monthly-update/runs/:id/approvals/:dataset)
//   GET  /workspaces/:id/texts          the public texts kept in the database (ds_datasets: description, coverage,
//                                       update policy, limitations, citation) and their change history (migration 262)
//   POST /workspaces/:id/texts/preview  { patch } → the dataset as GET /v1/datasets would publish it with the patch, and
//                                       what changes (nothing is written)
//   PUT  /workspaces/:id/texts          { patch, changelog_note } THE OWNER ONLY (Super Administrator): writes the texts,
//                                       one ds_text_changes row per field (before, after, the note), the activity log
//   POST /workspaces/:id/texts/changes/:cid/changelog   { written: true } marks that the website's Changelog entry exists
//   GET  /workspaces/:id/downloads      the public downloads, the admin archives, the dataset's snapshots and the reader
//                                       downloads of the last 30 days (counts only)
//
// The Bias Registry has a workspace here too (area "reports"); it is sealed: counts by status only, never a report.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { can, type Capability } from './permissions.js';
import { activity, recordStates, workspaceDefs, type WorkspaceDef } from './workspaces.js';
import { viewerOf } from './review.js';
import { queueSummary } from '../modules/review/store.js';
import { datasetRows, liveFacts, publicDataset } from '../modules/publishing/datasets.js';
import { GATED_DATASETS } from '../modules/publishing/monthly-gate.js';
import { approvalsOf, runItems } from '../jobs/monthly-update-approve.js';
import { collectorsGated, openRun } from '../jobs/monthly-update.js';
import { monthlySettings, nextScheduled } from '../intel/monthly.js';
import { INTEL_OBSERVATORIES, intelObservatory } from '../modules/observatories/definitions.js';
import { product } from '../modules/observatories/trackers/registry.js';
import { baseSql } from '../modules/observatories/trackers/query.js';

type Db = Deps['db'];
const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());

/** A database with a workspace: the M6.3 datasets, the Bias Registry (counts only) and the six intelligence observatories
 *  (kind 'lens', aipolicy 2.0 Phase 3: views over the databases; their own new records live in AI Models and Research
 *  Publications, which have their own workspaces). */
interface DbDef { id: string; area: string; kind: WorkspaceDef['kind'] | 'registry' | 'lens'; ws: WorkspaceDef | null }
export function databaseDefs(): DbDef[] {
  return [...workspaceDefs().map((w) => ({ id: w.id, area: w.area, kind: w.kind, ws: w })), { id: 'bias-registry', area: 'reports', kind: 'registry' as const, ws: null },
    ...INTEL_OBSERVATORIES.map((o) => ({ id: o.id, area: 'observatories', kind: 'lens' as const, ws: null }))];
}
/** The public texts of a dataset that live in the database (ds_datasets) and may be edited from its workspace. */
export const EDITABLE_TEXTS = ['description', 'coverage', 'update_policy', 'limitations', 'citation'] as const;
type TextField = (typeof EDITABLE_TEXTS)[number];
const TEXT_LABEL: Record<TextField, string> = { description: 'Description', coverage: 'Coverage note', update_policy: 'How it is updated', limitations: 'Limitations (one per line)', citation: 'How to cite' };
/** Where the downloads of a dataset are counted (reader_downloads.database). */
const DOWNLOAD_KEY: Record<string, string> = { 'law-and-standards': 'intel', 'algorithm-register': 'algorithms', 'incident-map': 'incidents', 'bias-registry': 'bias-registry', 'governance-implementation': 'governance-implementation' };
const TERMINAL_RUN = ['completed', 'partial', 'failed', 'cancelled'];

async function counts(db: Db, d: DbDef) {
  const held = (id: string) => db.query<{ n: number }>(`SELECT count(*)::int AS n FROM pub_holds WHERE dataset = $1 AND state = 'held'`, [id]).then((r) => r.rows[0]!.n);
  const corr = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM corr_requests WHERE dataset = $1 AND status IN ('received','in_review','needs_information')`, [d.id])).rows[0]!.n;
  if (d.kind === 'registry') {
    const by = Object.fromEntries((await db.query<{ status: string; n: number }>(`SELECT status, count(*)::int AS n FROM reports GROUP BY 1`)).rows.map((r) => [r.status, r.n]));
    const open = ['received', 'screening', 'triage', 'in_review', 'verifying'].reduce((a, s) => a + (by[s] ?? 0), 0);
    return { total: Object.values(by).reduce((a: number, n) => a + (n as number), 0), published: by.published ?? 0, held: by.held ?? 0, candidates: by.received ?? 0, in_review: open - (by.received ?? 0),
      corrections_open: corr, extra: [{ label: 'Cases waiting for a person', n: open, href: '#/reports' }],
      note: 'Bias Registry cases are confidential: only counts are shown here, and only aggregate figures are ever published.' };
  }
  if (d.kind === 'lens') {
    // An observatory's own trackers (owner decision of 1 Dec 2026): its items by review state, per tracker.
    const o = intelObservatory(d.id)!;
    const p = product(o.slug)!;
    let published = 0, candidates = 0, inReview = 0;
    const extra: { label: string; n: number; href: string }[] = [];
    for (const t of p.trackers.filter((x) => x.view !== 'profiles')) {
      const st = Object.fromEntries((await db.query<{ state: string; n: number }>(`SELECT o.state, count(*)::int AS n ${baseSql(t, 'preview')} GROUP BY 1`)).rows.map((r) => [r.state, r.n]));
      published += st.published ?? 0; candidates += st.candidate ?? 0; inReview += st.in_review ?? 0;
      extra.push({ label: `${t.label}: waiting for review (published: ${st.published ?? 0})`, n: (st.candidate ?? 0) + (st.in_review ?? 0), href: `#/intel-observatory/${o.slug}?tracker=${t.key}` });
    }
    return { total: published + candidates + inReview, published, held: 0, candidates, in_review: inReview, corrections_open: corr, extra,
      note: p.stage === 'active' ? 'An observatory follows its field with its own trackers. Each item is approved or rejected by a person (Approvals); nothing is published automatically.'
        : 'This observatory\'s trackers are in build (step 2). Its page shows its scope and the honest state until then.' };
  }
  if (d.kind === 'observatory') {
    const by = Object.fromEntries((await db.query<{ state: string; n: number }>(`SELECT state, count(*)::int AS n FROM obs_records WHERE dataset = $1 GROUP BY 1`, [d.id])).rows.map((r) => [r.state, r.n]));
    return { total: Object.values(by).reduce((a: number, n) => a + (n as number), 0), published: by.published ?? 0, held: await held(d.id), candidates: by.candidate ?? 0, in_review: by.in_review ?? 0, corrections_open: corr,
      extra: [{ label: 'Unpublished (taken off, with a reason)', n: by.unpublished ?? 0, href: `${d.ws!.records}?state=unpublished` }, { label: 'Rejected', n: by.rejected ?? 0, href: `${d.ws!.records}?state=rejected` }], note: null };
  }
  if (d.kind === 'governance') {
    const by = Object.fromEntries((await db.query<{ state: string; n: number }>(`SELECT review_state AS state, count(*)::int AS n FROM gov_observations GROUP BY 1`)).rows.map((r) => [r.state, r.n]));
    const ind = Object.fromEntries((await db.query<{ status: string; n: number }>(`SELECT status, count(*)::int AS n FROM gov_indicators GROUP BY 1`)).rows.map((r) => [r.status, r.n]));
    const pub = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM gov_public_observations`)).rows[0]!.n;
    return { total: Object.values(by).reduce((a: number, n) => a + (n as number), 0), published: pub, held: await held(d.id), candidates: by.proposed ?? 0, in_review: 0, corrections_open: corr,
      extra: [{ label: 'Indicators approved', n: ind.approved ?? 0, href: '#/governance' }, { label: 'Indicators in draft', n: ind.draft ?? 0, href: '#/governance' }],
      note: 'Values (observations) are public only when a person confirmed them and a researcher approved their indicator.' };
  }
  const st = await recordStates(db, d.ws!);
  const n = (s: string) => st.by_pub_state.find((x) => x.state === s)?.n ?? 0;
  const extra: { label: string; n: number; href: string }[] = [];
  if (d.id === 'law-and-standards') extra.push({ label: 'Proposals to verify', n: (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_proposals WHERE status IN ('pending','needs_research')`)).rows[0]!.n, href: '#/hub/verify' });
  if (d.id === 'algorithm-register') extra.push({ label: 'Hidden by a person', n: (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM algo_systems WHERE hidden_at IS NOT NULL`)).rows[0]!.n, href: '#/hub/register' });
  if (d.id === 'incident-map') extra.push({ label: 'Candidate cases', n: (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM im_cases WHERE state = 'candidate'`)).rows[0]!.n, href: '#/incident-map/cases' });
  return { total: st.total, published: st.published, held: 0, candidates: n('draft'), in_review: n('in_review'), corrections_open: corr, extra, note: st.note };
}

async function monthly(db: Db, id: string) {
  const gated = (GATED_DATASETS as readonly string[]).includes(id);
  const open = await openRun(db);
  const last = (await db.query<any>(`SELECT id::int AS id, status, requested_at, finished_at FROM mu_runs WHERE status = ANY($1::text[]) ORDER BY id DESC LIMIT 1`, [TERMINAL_RUN])).rows[0] ?? null;
  let lastOut = null;
  if (last) {
    const a = gated ? (await approvalsOf(db, last.id)).find((x) => x.dataset === id) ?? null : null;
    lastOut = { id: last.id, status: last.status, finished_at: iso(last.finished_at), waiting: a?.waiting ?? null, decision: a?.decision ?? null, link: `#/monthly-update/${last.id}` };
  }
  const due = last?.finished_at ? new Date(new Date(last.finished_at).getTime() + 30 * 864e5).toISOString() : null;
  const s = await monthlySettings(db);
  let progress = null;
  if (open) {
    const st = (await db.query<{ status: string; label: string; dataset: string | null }>(`SELECT status, label, dataset FROM mu_steps WHERE run_id = $1 ORDER BY seq`, [open.id])).rows;
    const done = st.filter((x) => ['succeeded', 'failed', 'skipped', 'waiting_for_ai', 'timed_out', 'cancelled'].includes(x.status)).length;
    progress = { done, total: st.length, current: st.filter((x) => ['running', 'queued', 'waiting'].includes(x.status)).map((x) => x.label.split(':')[0]).slice(0, 3) };
  }
  const can_run = !['bias-registry'].includes(id) && !(await db.query(`SELECT 1 FROM ds_datasets WHERE id = $1 AND status = 'retired'`, [id])).rows.length;
  return { gated, gate_on: await collectorsGated(db), can_run, open_run: open ? { id: open.id, status: open.status, datasets: open.options?.datasets ?? null, covers: !open.options?.datasets || open.options.datasets.includes(id), requested_by: open.requested_by, requested_at: iso(open.requested_at), progress, link: `#/monthly-update/${open.id}` } : null, last_run: lastOut, due_after: due,
    schedule: { enabled: s.enabled, next_scheduled: iso(nextScheduled(new Date(), s)) },
    explain: gated
      ? 'New items a monthly update finds in this database are published only once that update is approved for this database; the independent judges decide them (owner decision 17), so nothing waits for you (Monthly updates tab).'
      : id === 'algorithm-register' ? 'The update compares the official registers; you apply the refresh yourself (Settings → AI & automation → Database updates).'
        : id === 'incident-map' ? 'The update reads the official feeds; candidate cases become public only when a person publishes each one.'
          : id === 'bias-registry' ? 'The Bias Registry collects nothing: cases come from people who report them.'
            : intelObservatory(id) ? 'An observatory collects nothing itself: its new records are collected inside the monthly update by AI Models and Research Publications, and approved there.' : 'Not part of the monthly approval.' };
}

export function databaseWorkspaceAdmin(deps: Deps) {
  const { db, cfg } = deps;
  const app = new Hono<AdminEnv>();
  const defOf = (c: any) => {
    const d = databaseDefs().find((x) => x.id === c.req.param('id'));
    return d && can(c.get('staff').accountRole, `${d.area}:view` as Capability) ? d : null;
  };
  const rowOf = async (id: string) => (await datasetRows(db, { publicOnly: false })).find((r) => r.id === id) ?? null;
  const dsOut = (r: any) => ({ id: r.id, name: r.name, short_name: r.short_name, kind: r.kind, status: r.status, public: r.public, update_frequency: r.update_frequency,
    methodology_url: r.methodology_url, page_url: r.page_url, updated_at: iso(r.updated_at), updated_by: r.updated_by });

  app.get('/:id/summary', async (c) => {
    const d = defOf(c);
    const r = d && await rowOf(d.id);
    if (!d || !r) return c.json({ error: 'not_found' }, 404);
    const k = await counts(db, d);
    const v = await viewerOf(c, db);
    const q = (await queueSummary(db, v)).filter((x: any) => x.dataset === d.id);
    const lastChange = d.kind === 'registry'
      ? iso((await db.query<any>(`SELECT max(submitted_on) AS at FROM reports`)).rows[0]?.at)
      : d.kind === 'lens' ? iso((await db.query<any>(`SELECT max(updated_at) AS at FROM obs_records WHERE dataset = ANY($1::text[])`, [intelObservatory(d.id)!.own])).rows[0]?.at)
      : (await activity(db, d.ws!, 1))[0]?.at ?? null;
    const site = cfg.publicSiteUrl.replace(/\/$/, '');
    return c.json({ dataset: dsOut(r), counts: { ...k, review_tasks: q.reduce((a: number, x: any) => a + x.tasks, 0), review_high: q.reduce((a: number, x: any) => a + x.high, 0) },
      last_change_at: lastChange, monthly: await monthly(db, d.id),
      links: { methodology: r.methodology_url ? `${site}${r.methodology_url}` : null, public_page: r.public && r.page_url ? `${site}${r.page_url}` : null, review: `#/review?dataset=${encodeURIComponent(d.id)}` },
      can: { edit_texts: c.get('staff').accountRole === 'super_admin', approve_monthly: c.get('staff').accountRole === 'super_admin' },
      generated_at: new Date().toISOString() });
  });

  app.get('/:id/monthly', async (c) => {
    const d = defOf(c);
    if (!d) return c.json({ error: 'not_found' }, 404);
    const gated = (GATED_DATASETS as readonly string[]).includes(d.id);
    // the recent updates that concerned this database (all-database updates and updates started for it)
    const runs = (await db.query<any>(`SELECT id::int AS id, status, requested_by, requested_at, finished_at, report, options FROM mu_runs
      WHERE options->'datasets' IS NULL OR (options->'datasets') @> to_jsonb($1::text) ORDER BY id DESC LIMIT 12`, [d.id])).rows;
    const items = [];
    for (const r of runs) {
      const rep = (r.report?.datasets ?? []).find((x: any) => x.id === d.id) ?? null;
      const a = gated ? (await approvalsOf(db, r.id)).find((x) => x.dataset === d.id) ?? null : null;
      const waiting = gated && TERMINAL_RUN.includes(r.status) && !a?.decision?.decision?.startsWith('approved') ? (await runItems(db, r.id, d.id)).slice(0, 50) : [];
      items.push({ id: r.id, status: r.status, requested_by: r.requested_by, requested_at: iso(r.requested_at), finished_at: iso(r.finished_at), finished: TERMINAL_RUN.includes(r.status),
        report: rep ? { summary: rep.summary, sources: { tried: rep.sources?.tried, succeeded: rep.sources?.succeeded, failed: rep.sources?.failed }, new_candidates: rep.new_candidates, proposed_changes: rep.proposed_changes,
          duplicates: rep.duplicates, awaiting_review: rep.awaiting_review, published_now: rep.published_now, published_at_start: rep.published_at_start, errors: rep.errors ?? [], links: rep.links ?? [] } : null,
        approval: a ? { waiting: a.waiting, decision: a.decision, effect: a.effect } : null, waiting_ids: waiting, link: `#/monthly-update/${r.id}`,
        only_this: Array.isArray(r.options?.datasets), datasets: r.options?.datasets ?? null,
        item_decisions: (await db.query<{ decision: string; n: number }>(`SELECT decision, count(*)::int AS n FROM mu_item_approvals WHERE run_id = $1 AND dataset = $2 GROUP BY 1`, [r.id, d.id])).rows });
    }
    return c.json({ ...(await monthly(db, d.id)), dataset: d.id, gated, runs: items, can_approve: c.get('staff').accountRole === 'super_admin', can_start: can(c.get('staff').accountRole, 'automation:edit'),
      rules: ['Approve publishes this database’s new items of that update that pass the publication checklist, recorded as your approval; the rest stay in review with the reason.', 'Decline publishes nothing; you can approve later. An approval is final.', 'Law & Standards: approving lets the proposals be decided in “Proposals to verify”, one by one.'] });
  });

  // ---------------------------------------------------------------- the public texts kept in the database
  const textsOf = (r: any) => Object.fromEntries(EDITABLE_TEXTS.map((k) => [k, r[k] ?? (k === 'limitations' ? [] : null)]));
  const patchSchema = z.object({
    description: z.string().trim().min(10).max(2000).nullable().optional(), coverage: z.string().trim().max(2000).nullable().optional(),
    update_policy: z.string().trim().max(2000).nullable().optional(), limitations: z.array(z.string().trim().min(5).max(1500)).max(20).optional(),
    citation: z.string().trim().max(1000).nullable().optional(),
  }).strict();
  const diff = (r: any, patch: Record<string, unknown>) => (Object.keys(patch) as TextField[])
    .filter((k) => JSON.stringify(r[k] ?? null) !== JSON.stringify(patch[k] ?? null)).map((k) => ({ field: k, label: TEXT_LABEL[k], before: r[k] ?? null, after: patch[k] ?? null }));
  const opts = { registryPublicMin: cfg.registryPublicMin, registryCellMin: cfg.registryCellMin };

  app.get('/:id/texts', async (c) => {
    const d = defOf(c);
    const r = d && await rowOf(d.id);
    if (!d || !r) return c.json({ error: 'not_found' }, 404);
    const history = (await db.query<any>(`SELECT id::int AS id, field, before, after, changelog_note, changelog_written, changed_by, changed_at FROM ds_text_changes WHERE dataset = $1 ORDER BY changed_at DESC, id DESC LIMIT 100`, [d.id])).rows
      .map((h) => ({ ...h, label: TEXT_LABEL[h.field as TextField] ?? h.field, changed_at: iso(h.changed_at) }));
    return c.json({ dataset: dsOut(r), texts: textsOf(r), labels: TEXT_LABEL, history, can_edit: c.get('staff').accountRole === 'super_admin',
      rules: ['These texts are public: GET /v1/datasets and the website’s dataset descriptions read them.', 'Every change asks for a changelog note; a substantive change to a public claim also needs a dated entry in the website’s Changelog (CLAUDE.md rule 7). Mark it here once it is written.',
        'Keep the content rules: pre-launch tense where something is not yet live, “in scope” rather than “covered”, nothing labelled peer-reviewed unless it is.'] });
  });

  app.post('/:id/texts/preview', async (c) => {
    const d = defOf(c);
    const r = d && await rowOf(d.id);
    if (!d || !r) return c.json({ error: 'not_found' }, 404);
    const b = patchSchema.safeParse((await readJson(c) as any)?.patch ?? {});
    if (!b.success) return c.json({ error: 'invalid', fields: b.error.issues.map((i) => i.path.join('.')) }, 400);
    const next = { ...r, ...b.data } as typeof r;
    return c.json({ changes: diff(r, b.data), public: publicDataset(next, await liveFacts(db, next, opts), opts), listed_publicly: r.public });
  });

  app.put('/:id/texts', async (c) => {
    const s = c.get('staff');
    if (s.accountRole !== 'super_admin') return c.json({ error: 'owner_only', message: 'Only the owner (Super Administrator) edits the public texts of a database.' }, 403);
    const d = defOf(c);
    const r = d && await rowOf(d.id);
    if (!d || !r) return c.json({ error: 'not_found' }, 404);
    const body = (await readJson(c)) as any;
    const b = patchSchema.safeParse(body?.patch ?? {});
    const note = typeof body?.changelog_note === 'string' ? body.changelog_note.trim().slice(0, 1000) : '';
    if (!b.success) return c.json({ error: 'invalid', fields: b.error.issues.map((i) => i.path.join('.')) }, 400);
    if (note.length < 10) return c.json({ error: 'changelog_note_required', message: 'Write a changelog note (at least 10 characters): what changed and why.' }, 400);
    const changes = diff(r, b.data);
    if (!changes.length) return c.json({ ok: true, changes: [] });
    await db.query(`UPDATE ds_datasets SET ${changes.map((x, i) => `${x.field} = $${i + 2}${x.field === 'limitations' ? '::jsonb' : ''}`).join(', ')}, updated_by = $${changes.length + 2}, updated_at = now() WHERE id = $1`,
      [d.id, ...changes.map((x) => (x.field === 'limitations' ? JSON.stringify(x.after ?? []) : x.after)), s.name]);
    for (const x of changes) await db.query(`INSERT INTO ds_text_changes (dataset, field, before, after, changelog_note, changed_by, changed_by_staff) VALUES ($1,$2,$3::jsonb,$4::jsonb,$5,$6,$7)`,
      [d.id, x.field, JSON.stringify(x.before), JSON.stringify(x.after), note, s.name, s.id]);
    await audit(deps, s, 'edited the public texts of a database', d.id, { fields: changes.map((x) => x.field), changelog_note: note });
    return c.json({ ok: true, changes });
  });

  app.post('/:id/texts/changes/:cid/changelog', async (c) => {
    const s = c.get('staff');
    if (s.accountRole !== 'super_admin') return c.json({ error: 'owner_only' }, 403);
    const d = defOf(c);
    if (!d || !/^\d{1,12}$/.test(c.req.param('cid'))) return c.json({ error: 'not_found' }, 404);
    const b = z.object({ written: z.boolean() }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const u = await db.query(`UPDATE ds_text_changes SET changelog_written = $3 WHERE id = $1 AND dataset = $2 RETURNING id`, [Number(c.req.param('cid')), d.id, b.data.written]);
    if (!u.rows.length) return c.json({ error: 'not_found' }, 404);
    await audit(deps, s, b.data.written ? 'marked a database text change as entered in the Changelog' : 'marked a database text change as not yet in the Changelog', `${d.id} #${c.req.param('cid')}`);
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------- downloads
  app.get('/:id/downloads', async (c) => {
    const d = defOf(c);
    const r = d && await rowOf(d.id);
    if (!d || !r) return c.json({ error: 'not_found' }, 404);
    const lens = intelObservatory(d.id);
    const exports = d.ws?.exports ?? (lens ? [{ label: 'What\'s new this month (JSON, public API)', href: `/v1/observatories/${lens.slug}/feed`, kind: 'public' as const },
      ...(product(lens.slug)?.trackers ?? []).map((t) => ({ label: `${t.label} (JSON, public API)`, href: `/v1/observatories/${lens.slug}/trackers/${t.key}`, kind: 'public' as const })),
      { label: 'Indicators (JSON, public API)', href: `/v1/observatories/${lens.slug}/indicators`, kind: 'public' as const }] : null) ?? (d.id === 'bias-registry' ? (['csv', 'xlsx', 'json'] as const).map((f) => ({ label: `Published aggregate tables (${f.toUpperCase()}, reader account)`, href: `/v1/registry/aggregates.${f}`, kind: 'public' as const })) : []);
    const snapshots = (await db.query<any>(`SELECT version, created_at, row_counts, checksum, created_by FROM ds_snapshots WHERE dataset = $1 ORDER BY created_at DESC LIMIT 24`, [d.id])).rows.map((s) => ({ ...s, created_at: iso(s.created_at) }));
    const key = DOWNLOAD_KEY[d.id] ?? d.id;
    const dl = (await db.query<any>(`SELECT format, count(*)::int AS n, count(DISTINCT user_id)::int AS readers FROM reader_downloads WHERE database = $1 AND downloaded_at > now() - interval '30 days' GROUP BY 1 ORDER BY 2 DESC`, [key])).rows;
    return c.json({ exports, snapshots, snapshot_screen: '#/datasets', downloads_30d: dl, research_export: d.id === 'bias-registry' ? '#/research' : null,
      note: 'Public downloads need a free reader account; the counts are the number of downloads and of distinct readers, never who.' });
  });
  return app;
}
