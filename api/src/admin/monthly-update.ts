// Settings → Monthly update (owner, 24 Nov 2026, finishing package item 7; docs/MONTHLY-UPDATE.md). Super Administrators
// and Administrators (area automation; ROUTE_CAPABILITIES row /monthly-update).
//
//   GET  /                         the switch, AI state, the plan, the open run and the latest runs
//   POST /start                    start a run (one at a time: a second start returns the open run, 200)
//   GET  /runs/:id                 the run, its steps (live progress) and its report
//   POST /runs/:id/cancel          cancel (queued work at once; a working step stops at its next source)
//   GET  /runs/:id/report.xlsx     the run report as an Excel workbook
//   POST /runs/:id/approvals/:dataset   { decision: approve | decline, note }  the owner's approval of ONE database's changes
//                                  of a finished run (Super Administrator only; migration 258, jobs/monthly-update-approve.ts)
//
// The web request never runs a step: the worker job "monthly-update" carries the run out. Every action is in the activity log.
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { workbook } from './excel.js';
import { readAiControl } from '../ai/control.js';
import { collectorsGated, GATE_KEY, getRun, MU_JOB, openRun, plan, requestCancel, startRun, stepsOf, TERMINAL, type RunRow, type StepRow } from '../jobs/monthly-update.js';
import { buildReport, type RunReport } from '../jobs/monthly-update-report.js';
import { approvalsOf, decideDataset, ApprovalError } from '../jobs/monthly-update-approve.js';
import { monthlyReviewRoutes } from './monthly-review.js';
import { writeRoundup } from '../news/update-articles.js';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());

const shapeRun = (r: RunRow) => ({ id: r.id, status: r.status, requested_by: r.requested_by, requested_at: iso(r.requested_at), started_at: iso(r.started_at), finished_at: iso(r.finished_at),
  cancel_requested_by: r.cancel_requested_by, cancel_requested_at: iso(r.cancel_requested_at), ai_paused: r.ai_paused, last_tick_at: iso(r.last_tick_at), error: r.error,
  notice: r.notice ? { channel: r.notice.channel, sent: !!r.notice.sent, at: r.notice.at, reason: r.notice.reason ?? null } : null,
  totals: r.report?.totals ?? null });
const shapeStep = (s: StepRow) => ({ seq: s.seq, key: s.key, phase: s.phase, phase_label: s.phase_label, dataset: s.dataset, label: s.label, kind: s.kind, status: s.status,
  started_at: iso(s.started_at), finished_at: iso(s.finished_at), wait_until: iso(s.wait_until), error: s.error, result: s.result ?? {} });

export function monthlyUpdateAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();

  app.get('/', async (c) => {
    const open = await openRun(db);
    const runs = (await db.query<RunRow>(`SELECT id::int AS id, status, requested_by, requested_by_id::text AS requested_by_id, requested_at, started_at, finished_at, cancel_requested_by, cancel_requested_at, ai_paused, options, '{}'::jsonb AS baseline,
        CASE WHEN report IS NULL THEN NULL ELSE jsonb_build_object('totals', report->'totals', 'status', report->'status') END AS report, notice, last_tick_at, error FROM mu_runs ORDER BY id DESC LIMIT 12`)).rows;
    const tick = (await db.query<{ at: string | null }>(`SELECT max(started_at) AS at FROM job_runs WHERE job = $1`, [MU_JOB])).rows[0]?.at ?? null;
    const paused = ((await db.query<{ value: string[] }>(`SELECT value FROM settings WHERE key = 'jobs.paused'`)).rows[0]?.value ?? []).includes(MU_JOB);
    const ai = await readAiControl(db, !!deps.cfg.ai.startPaused, true);
    return c.json({
      gate: { key: GATE_KEY, on: await collectorsGated(db), where: '#/config' },
      ai: { paused: ai.paused },
      worker: { last_tick_at: iso(tick), job: MU_JOB, paused },
      plan: plan(), open: open ? shapeRun(open) : null, runs: runs.map(shapeRun),
      rules: ['Nothing is published by the update: new and changed items go to the review queues of their datasets, and they can be published only after the owner has approved that database for the update (below the report, one database at a time).', 'AI steps are not run while AI is paused; they are listed as waiting for the AI switch.',
        'The Algorithm Register is compared, not refreshed: apply its refresh in Databases: updates.', 'One update at a time; it continues after a restart of the worker.'],
    });
  });

  app.post('/start', async (c) => {
    const s = c.get('staff');
    const r = await startRun(db, { by: s.name, byId: s.id, startPaused: !!deps.cfg.ai.startPaused });
    if (r.created) await audit(deps, s, 'started the monthly update', `run ${r.run.id}`, { ai_paused: r.run.ai_paused });
    return c.json({ created: r.created, run: shapeRun(r.run), message: r.created ? 'The monthly update is queued; the worker starts it within a minute.' : `Monthly update #${r.run.id} is already ${r.run.status}.` }, r.created ? 201 : 200);
  });

  const runOf = async (id: string) => (/^\d{1,12}$/.test(id) ? getRun(db, Number(id)) : null);

  app.get('/runs/:id', async (c) => {
    const run = await runOf(c.req.param('id'));
    if (!run) return c.json({ error: 'not_found' }, 404);
    const steps = await stepsOf(db, run.id);
    const doneN = steps.filter((s) => TERMINAL.includes(s.status)).length;
    const current = steps.filter((s) => ['running', 'queued', 'waiting'].includes(s.status)).map((s) => ({ key: s.key, label: s.label, status: s.status, summary: (s.result as any)?.summary ?? null }));
    return c.json({ run: shapeRun(run), progress: { done: doneN, total: steps.length, current }, steps: steps.map(shapeStep), report: run.report ?? null,
      approvals: await approvalsOf(db, run.id), can_approve: c.get('staff').accountRole === 'super_admin' });
  });

  app.post('/runs/:id/approvals/:dataset', async (c) => {
    const run = await runOf(c.req.param('id'));
    if (!run) return c.json({ error: 'not_found' }, 404);
    const b = (await c.req.json().catch(() => null)) ?? {};
    if (b.decision !== 'approve' && b.decision !== 'decline') return c.json({ error: 'invalid', message: 'decision: approve or decline' }, 400);
    const s = c.get('staff');
    const note = typeof b.note === 'string' && b.note.trim() ? b.note.trim().slice(0, 1000) : null;
    try {
      const outcome = await decideDataset(db, run.id, c.req.param('dataset'), b.decision, { id: s.id, name: s.name, role: s.accountRole }, note, { registryPublicMin: deps.cfg.registryPublicMin, registryCellMin: deps.cfg.registryCellMin });
      await audit(deps, s, b.decision === 'approve' ? 'approved the monthly update for a database' : 'declined the monthly update for a database', `run ${run.id}: ${c.req.param('dataset')}`,
        { published: outcome.published.length, left_in_review: outcome.left_in_review.length, released: outcome.released });
      // Phase 4: once every database of the run has a decision and at least one was approved, the monthly round-up
      // "New in our records this month" is written (one per month; aipolicy update, docs/AIPOLICY-NEWS.md §11.2).
      const approvals = await approvalsOf(db, run.id);
      let roundup: unknown = null;
      if (approvals.length && approvals.every((a) => a.decision) && approvals.some((a) => a.decision?.decision === 'approved')) {
        try { const r = await writeRoundup(db, { by: `monthly update #${run.id}`, runId: run.id }); roundup = r.article ? { id: r.article.id, state: r.article.state, slug: r.article.slug } : { skipped: r.skipped }; }
        catch (e) { roundup = { error: String((e as Error).message).slice(0, 200) }; }
      }
      return c.json({ ok: true, outcome, approvals, roundup });
    } catch (e) {
      if (e instanceof ApprovalError) return c.json({ error: e.code, message: e.message }, e.status);
      throw e;
    }
  });

  // The owner writes the round-up by hand (e.g. when a database stays undecided): one per month.
  app.post('/runs/:id/roundup', async (c) => {
    const run = await runOf(c.req.param('id'));
    if (!run) return c.json({ error: 'not_found' }, 404);
    if (c.get('staff').accountRole !== 'super_admin') return c.json({ error: 'owner_only' }, 403);
    const r = await writeRoundup(db, { by: c.get('staff').name, runId: run.id });
    await audit(deps, c.get('staff'), 'wrote the monthly round-up', `run ${run.id}`, { skipped: r.skipped });
    return c.json({ created: r.created, skipped: r.skipped, article: r.article ? { id: r.article.id, state: r.article.state, slug: r.article.slug, held_reason: r.article.held_reason } : null });
  });

  monthlyReviewRoutes(app, deps);

  app.post('/runs/:id/cancel', async (c) => {
    const run = await runOf(c.req.param('id'));
    if (!run) return c.json({ error: 'not_found' }, 404);
    const r = await requestCancel(db, run.id, c.get('staff').name);
    if (!r) return c.json({ error: 'conflict', message: 'Only a queued or running update can be cancelled.' }, 409);
    await audit(deps, c.get('staff'), 'cancelled the monthly update', `run ${run.id}`);
    return c.json({ ok: true, run: shapeRun(r), message: 'Cancelling: queued work is cancelled now; a step that is working stops at its next source.' });
  });

  app.get('/runs/:id/report.xlsx', async (c) => {
    const run = await runOf(c.req.param('id'));
    if (!run) return c.json({ error: 'not_found' }, 404);
    // A finished run has its stored report; for a run still in progress the report is built now (provisional).
    const report: RunReport = run.report ?? await buildReport(db, run.id);
    await audit(deps, c.get('staff'), 'downloaded the monthly update report', `run ${run.id}`, { format: 'xlsx' });
    const buf = await reportWorkbook(report, !run.report);
    return c.body(new Uint8Array(buf), 200, { 'Content-Type': XLSX, 'Content-Disposition': `attachment; filename="aipolicy-monthly-update-${run.id}.xlsx"` });
  });

  return app;
}

/** The run report as a workbook: About (the plain-English report), Datasets, Source failures, Not collected, Steps. */
export function reportWorkbook(r: RunReport, provisional = false) {
  return workbook(`aipolicy monthly update #${r.run_id}${provisional ? ' (in progress: provisional)' : ''}`, [
    ...r.text, '',
    'Nothing was published by this update. Links in the Datasets sheet are the admin panel\'s review lists (open them after signing in).',
    `Started by ${r.requested_by}; started ${r.started_at ?? '—'}; report generated ${r.generated_at}.`,
  ], [
    { name: 'Datasets', columns: [
      { header: 'Dataset', key: 'name', width: 44 }, { header: 'Sources tried', key: 'tried' }, { header: 'Read', key: 'ok' }, { header: 'Failed', key: 'failed' }, { header: 'Still waiting', key: 'waiting' },
      { header: 'New candidates', key: 'new_candidates' }, { header: 'Proposed changes', key: 'proposed_changes' }, { header: 'Relationships proposed', key: 'relationships_proposed' }, { header: 'Possible duplicates', key: 'duplicates' },
      { header: 'Waiting for review', key: 'awaiting_review' }, { header: 'of which new', key: 'awaiting_review_new' }, { header: 'Published at start', key: 'published_at_start' }, { header: 'Published now', key: 'published_now' },
      { header: 'Errors', key: 'errors', width: 60 }, { header: 'Summary', key: 'summary', width: 90 }, { header: 'Review lists (admin)', key: 'links', width: 60 }, { header: 'Note', key: 'note', width: 60 }],
    rows: r.datasets.map((d) => ({ name: d.name, tried: d.sources.tried, ok: d.sources.succeeded, failed: d.sources.failed, waiting: d.sources.waiting, new_candidates: d.new_candidates, proposed_changes: d.proposed_changes,
      relationships_proposed: d.relationships_proposed, duplicates: d.duplicates, awaiting_review: d.awaiting_review, awaiting_review_new: d.awaiting_review_new, published_at_start: d.published_at_start, published_now: d.published_now,
      errors: d.errors, summary: d.summary, links: d.links.map((l) => `${l.label}: ${l.href}`), note: d.note ?? '' })) },
    { name: 'Source failures', columns: [{ header: 'Dataset', key: 'dataset', width: 40 }, { header: 'Source', key: 'name', width: 50 }, { header: 'Source id or address', key: 'id', width: 50 }, { header: 'Reason', key: 'reason', width: 80 }],
      rows: r.datasets.flatMap((d) => d.sources.failures.map((f) => ({ dataset: d.name, ...f }))) },
    { name: 'Not collected', columns: [{ header: 'Dataset', key: 'dataset', width: 40 }, { header: 'Source', key: 'name', width: 50 }, { header: 'Source id', key: 'id', width: 40 }, { header: 'Why not', key: 'reason', width: 70 }],
      rows: r.datasets.flatMap((d) => d.sources.not_collected.map((f) => ({ dataset: d.name, ...f }))) },
    { name: 'Steps', columns: [{ header: 'No.', key: 'seq' }, { header: 'Phase', key: 'phase_label', width: 36 }, { header: 'Dataset', key: 'dataset', width: 24 }, { header: 'Step', key: 'label', width: 80 }, { header: 'Status', key: 'status', width: 16 },
      { header: 'Result', key: 'summary', width: 90 }, { header: 'Started', key: 'started_at', width: 22 }, { header: 'Finished', key: 'finished_at', width: 22 }, { header: 'Error', key: 'error', width: 60 }],
      rows: r.steps.map((s) => ({ ...s, dataset: s.dataset ?? 'platform', status: s.status === 'waiting_for_ai' ? 'waiting for AI switch' : s.status.replace(/_/g, ' ') })) },
  ]);
}
