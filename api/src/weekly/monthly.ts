// aipolicy Monthly — the draft produced after a monthly update (owner, 24 Nov 2026; docs/AIPOLICY-MONTHLY.md).
//
//   autoDraft      (worker, every minute) a monthly update run (mu_runs) that finished — completed or partial — and that
//                  the newsletter has not handled yet gets a draft: a new monthly edition for the period since the previous
//                  monthly edition (or the calendar month), or the open monthly draft extended to the run's end. One row
//                  in newsletter_auto_drafts per run makes this idempotent. Nothing is ever sent from here.
//   draftMonthly   collect → public gate → with AI paused (or no AI provider): the template edition below; with AI on:
//                  the existing AI path (editions.prepare: selection, writing, the grounding checks). Either way the
//                  version is checked (generate.ts) and needs the existing version-bound approval; the public gate runs
//                  again at approval and right before any send (editions.ts).
//   templateEdition  only fixed sentences and the records' own PUBLISHED fields (title, summary, date, link): one block per
//                  database with its figures and its new, updated and corrected records; the Bias Registry only as its
//                  published aggregate; "In the news this month" with each article's headline, date, link and its own
//                  approved summary (the dek). No generated prose.
import type { Db } from '../db.js';
import type { Ai } from '../ai/llm.js';
import type { Config } from '../config.js';
import { readAiControl } from '../ai/control.js';
import { log } from '../core/log.js';
import { publicDatasets } from '../modules/intelligence/datasets.js';
import { collectCandidates } from './collect.js';
import { publicGate } from './public-gate.js';
import { selectForEdition } from './select.js';
import { saveVersion, type Edition } from './generate.js';
import { createEdition, monthlyPeriod, prepare, renderPdfFor } from './editions.js';
import { weeklySettings } from './settings.js';
import { approvalsOf } from '../jobs/monthly-update-approve.js';
import { openWindow } from '../modules/automation/window.js';

/** Whether the owner has decided every database of a run that brought something in (migration 258/264). */
export async function approvalsDone(db: Db, runId: number) {
  return (await approvalsOf(db, runId)).every((a) => a.waiting === 0 || !!a.decision);
}
/** Finished all-database runs of the last 35 days whose approvals are still open (the draft waits for them). */
export async function runsWaitingForApprovals(db: Db) {
  const runs = (await db.query<{ id: number }>(`SELECT id::int AS id FROM mu_runs WHERE status IN ('completed','partial') AND finished_at > now() - interval '35 days' AND options->'datasets' IS NULL ORDER BY id DESC LIMIT 6`)).rows;
  const out: number[] = [];
  for (const r of runs) if (!(await approvalsDone(db, r.id))) out.push(r.id);
  return out;
}

/**
 * The automatically drafted edition that waits for the owner (Today and the top of the newsletter page): the newest open
 * monthly edition drafted after a monthly update (or on the calendar day) and not yet sending or sent. `state`:
 * drafting (the worker is still building it), ready (read, edit, publish), approved (one version approved: send it),
 * blocked (a check stopped it: open it). Null when there is none. Nothing here sends anything (owner decision of
 * 25 Nov 2026: every edition is published only by the owner, from the admin).
 */
export async function draftReady(db: Db) {
  const e = (await db.query<any>(`SELECT e.id, e.number, e.status, e.block_reason, e.current_version, e.period_start, e.period_end, e.mu_run_id, e.request, e.created_at,
      (SELECT max(a.at) FROM newsletter_auto_drafts a WHERE a.edition_id = e.id AND a.outcome IN ('drafted','updated')) AS drafted_at
    FROM newsletter_editions e WHERE e.cadence = 'monthly' AND e.status NOT IN ('scheduled','sending','distributed','archived') AND (e.mu_run_id IS NOT NULL OR e.created_by = 'schedule')
    ORDER BY e.created_at DESC LIMIT 1`)).rows[0];
  if (!e) return null;
  const state = e.request || !e.current_version || ['draft', 'data_check', 'generating', 'quality_review', 'confidentiality_review'].includes(e.status) ? 'drafting'
    : e.status === 'approved' ? 'approved' : ['blocked', 'failed'].includes(e.status) ? 'blocked' : 'ready';
  return { edition_id: e.id as string, state, status: e.status as string, block_reason: e.block_reason as string | null, version: e.current_version == null ? null : Number(e.current_version),
    period_start: day10(e.period_start), period_end: day10(e.period_end), run_id: e.mu_run_id == null ? null : Number(e.mu_run_id),
    drafted_at: new Date(e.drafted_at ?? e.created_at).toISOString(), link: `#/newsletter/${e.id}` };
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const day10 = (v: unknown) => (v == null ? null : (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10));
const fmtDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const fmtMonth = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const clip = (s: string | null | undefined, n: number) => (s ? (s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…` : s) : null);

/** Is AI available for drafting right now? (A provider is configured, the owner's AI switch is on and — since aipolicy
 *  2.0 Phase 4 — a monthly cycle has its AI window open: the newsletter tasks are mode B and the gateway refuses them
 *  between cycles, so outside a cycle the edition is drafted from the template.) */
export async function aiDrafting(db: Db, ai: Ai | null, cfg: Config) {
  if (!ai) return false;
  if ((await readAiControl(db, !!cfg.ai?.startPaused, true)).paused) return false;
  return !!(await openWindow(db));
}

/**
 * Stage 8 of the monthly cycle (docs/AUTOMATION.md §3): draft aipolicy Monthly for the cycle's monthly update run NOW,
 * while the cycle's AI window is open (AI path when AI is on; the template otherwise). The owner's rules stay: the
 * draft waits until every database of the run has been decided (25 Nov 2026) — then the newsletter job drafts it later
 * (from the template, since AI is refused between cycles) — and nothing is ever sent from here (migration 265).
 */
export async function draftForCycle(db: Db, ai: Ai | null, cfg: Config, runId: number | null, by: string) {
  if (!runId) return { status: 'skipped' as const, note: 'No monthly update run in this cycle.' };
  const run = (await db.query<{ status: string; scoped: boolean }>(`SELECT status, options->'datasets' IS NOT NULL AS scoped FROM mu_runs WHERE id = $1`, [runId])).rows[0];
  if (!run || run.scoped) return { status: 'skipped' as const, note: 'An update of some databases only: it feeds the next edition through what it published.' };
  if (!['completed', 'partial'].includes(run.status)) return { status: 'skipped' as const, note: `The monthly update run is ${run.status}: no draft.` };
  if (!(await weeklySettings(db)).schedule.afterMonthlyUpdate) return { status: 'off' as const, note: 'Drafting after a monthly update is switched off (aipolicy Monthly settings).' };
  if (!(await approvalsDone(db, runId))) return { status: 'waiting_for_approvals' as const, note: 'The draft waits until the owner has decided every database of the run; the newsletter job then drafts it (from the template outside a cycle).' };
  const auto = await autoDraftAfterRuns(db);
  const edition = auto && 'edition' in auto ? auto.edition as string : null;
  if (!edition) return { status: 'skipped' as const, note: auto && 'skipped' in auto ? 'The open monthly edition is already approved or sending: it was not changed.' : 'This run already has its draft.' };
  await db.query(`UPDATE newsletter_editions SET request = NULL WHERE id = $1`, [edition]);
  const r = await draftMonthly(db, ai, edition, cfg, by);
  return { status: 'drafted' as const, edition, mode: r.mode, note: 'Drafted. The owner reads, edits and publishes it from the admin; nothing is sent automatically.' };
}

/** Which database a candidate belongs to (null: not a database item). */
function datasetOf(c: { ref: string; module: string }) {
  if (c.module === 'hub') return 'law-and-standards';
  const [kind, rest] = [c.ref.split(':')[0], c.ref.split(':')[1]];
  if (kind === 'dataset' || kind === 'figures') return rest ?? null;
  if (kind === 'registry') return 'bias-registry';
  return null;
}

/** The template edition: fixed text plus the published fields of the edition's eligible candidates. */
export async function templateEdition(db: Db, editionId: string): Promise<{ content: Edition; cited: string[] }> {
  const ed = (await db.query<any>(`SELECT period_start, period_end FROM newsletter_editions WHERE id = $1`, [editionId])).rows[0];
  const start = day10(ed.period_start)!, end = day10(ed.period_end)!;
  const cands = (await db.query<any>(`SELECT * FROM newsletter_candidates WHERE edition_id = $1 AND eligible ORDER BY published_date NULLS LAST, title`, [editionId])).rows;
  const cited = new Set<string>();
  const use = (c: any) => { cited.add(c.ref); return [c.cite as string]; };
  const sameMonth = start.slice(0, 7) === end.slice(0, 7) && start.endsWith('-01');
  const label = sameMonth ? fmtMonth(end) : `${fmtDay(start)} – ${fmtDay(end)}`;

  // One block per database, in the order of their numbers (the Bias Registry with its published aggregate only).
  const order = (await publicDatasets(db)).map((d) => ({ id: d.id, name: d.name }));
  const datasets: NonNullable<Edition['datasets']> = [];
  const glance: Edition['at_a_glance'] = [];
  for (const d of order) {
    const mine = cands.filter((c) => datasetOf(c) === d.id);
    const fig = mine.find((c) => c.dev_type === 'dataset_figures');
    if (fig) glance.push({ label: d.name, text: fig.summary, cites: use(fig) });
    const items: NonNullable<Edition['datasets']>[number]['items'] = [];
    const kindOf = (c: any) => (c.dev_type === 'dataset_figures' ? null : c.dev_type?.endsWith('_changed') ? 'Updated'
      : c.dev_type === 'register_entries' ? 'New entries' : c.dev_type === 'governance_indicator' ? 'Indicator approved'
      : c.dev_type === 'registry_statistics' ? 'Published aggregate' : c.ref.startsWith('hub_dev:') ? 'Verified development'
      : c.dev_type === 'upcoming_milestone' ? null : 'New');
    for (const k of ['New', 'New entries', 'Verified development', 'Indicator approved', 'Updated', 'Published aggregate']) {
      for (const c of mine.filter((x) => kindOf(x) === k)) {
        if (c.dev_type === 'registry_statistics') {
          items.push({ label: k, heading: 'The Bias Registry published its aggregate figures', text: 'Counts only, with small groups withheld. Individual reports are never published.', date: day10(c.published_date), cites: use(c) });
          continue;
        }
        items.push({ label: k, heading: c.title, text: clip(c.summary, 600), date: day10(c.published_date), cites: use(c) });
      }
    }
    if (!items.length && !fig) continue;
    datasets.push({ id: d.id, title: d.name, intro: items.length ? null : 'No new or updated records were published in this database in the period.', items });
  }
  // Corrections published in the period (records still public), one block across the databases.
  const corr = cands.filter((c) => c.dev_type === 'correction');
  if (corr.length) datasets.push({ id: 'corrections', title: 'Corrections published', intro: 'Correction, clarification and update notes published on public records in the period.',
    items: corr.map((c) => ({ label: c.title.split(':')[0], heading: c.title.replace(/^[A-Za-z]+:\s*/, ''), text: clip(c.summary, 600), date: day10(c.published_date), cites: use(c) })) });
  // Research outputs and study results published in the period, as their authors published them.
  const research = cands.filter((c) => c.module === 'research' && c.dev_type !== 'open_study' && c.published_date && day10(c.published_date)! >= start && day10(c.published_date)! <= end);
  if (research.length) datasets.push({ id: 'research', title: 'Research', intro: null,
    items: research.map((c) => ({ label: c.status_label ? clip(c.status_label, 40) : null, heading: c.title, text: clip(c.summary, 600), date: day10(c.published_date), cites: use(c) })) });

  // In the news this month: the articles' own headline, date, link and approved summary (dek).
  const newsC = cands.filter((c) => c.module === 'news');
  const deks = new Map((await db.query<{ id: string; dek: string | null }>(`SELECT id::text AS id, dek FROM news_stories WHERE status = 'published' AND id::text = ANY($1::text[])`, [newsC.map((c) => c.ref.slice(5))])).rows.map((r) => [r.id, r.dek]));
  const news = newsC.filter((c) => deks.has(c.ref.slice(5))).map((c) => ({ headline: c.title, date: day10(c.published_date), summary: clip(deks.get(c.ref.slice(5)) ?? null, 600), cites: use(c) }));

  const watch = cands.filter((c) => c.dev_type === 'upcoming_milestone').slice(0, 5).map((c) => ({ date: day10(c.event_date), text: c.title, cites: use(c) }));
  const total = datasets.reduce((a, d) => a + d.items.length, 0);
  const content: Edition = {
    headline: `What was published: ${label}`,
    intro: `This edition lists what aipolicy published from ${fmtDay(start)} to ${fmtDay(end)}: new and updated records in each database, corrections, coverage figures, and the AI Policy News articles of the period. Every item links to its record or article.`,
    editorial_note: '',
    key_developments: [],
    at_a_glance: glance.slice(0, 8),
    sections: [],
    watch_next: watch,
    platform: [],
    datasets,
    news,
    drafting: 'template',
  };
  if (!total && !news.length) content.intro = `Nothing new was published from ${fmtDay(start)} to ${fmtDay(end)}.`;
  return { content, cited: [...cited] };
}

/**
 * Draft (or draft again) a monthly edition: collect, gate, then the template (AI paused) or the AI path (AI on). The
 * result is a new version awaiting approval (or blocked, with the reason); nothing is approved or sent here.
 */
export async function draftMonthly(db: Db, ai: Ai | null, id: string, cfg: Config, by: string) {
  const ed = (await db.query<any>(`SELECT * FROM newsletter_editions WHERE id = $1`, [id])).rows[0];
  if (!ed) throw new Error('not found');
  if (['approved', 'scheduled', 'sending', 'distributed', 'archived'].includes(ed.status)) throw Object.assign(new Error(`edition is ${ed.status}`), { code: 'wrong_status' });
  if (await aiDrafting(db, ai, cfg)) return { mode: 'ai' as const, ...(await prepare(db, ai, id, cfg, by, { generate: true })) };
  const site = cfg.publicSiteUrl.replace(/\/$/, '');
  await db.query(`UPDATE newsletter_editions SET status = 'data_check', updated_at = now() WHERE id = $1`, [id]);
  const start = day10(ed.period_start)!, end = day10(ed.period_end)!;
  const collected = await collectCandidates(db, id, start, end, site);
  await publicGate(db, id, 'collection');
  await selectForEdition(db, null, id);   // the selection report (no AI: module order); the template then lists every eligible item
  const { content, cited } = await templateEdition(db, id);
  await db.query(`UPDATE newsletter_candidates SET included = (ref = ANY($2::text[])), reason = CASE WHEN ref = ANY($2::text[]) THEN 'Listed in the template draft (published in the period)' ELSE coalesce(reason, eligibility_reason) END WHERE edition_id = $1`, [id, cited]);
  await db.query(`UPDATE newsletter_editions SET selection = jsonb_set(coalesce(selection, '{}'::jsonb), '{included}', to_jsonb($2::int)) || jsonb_build_object('scoring', jsonb_build_object('model', NULL, 'note', 'Template draft (AI paused): every eligible item published in the period is listed')) WHERE id = $1`, [id, cited.length]);
  const r = await saveVersion(db, id, content, 'system', by, 'Drafted from the monthly template');
  if (!cited.length) await db.query(`UPDATE newsletter_editions SET status = 'blocked', block_reason = 'Nothing was published in this period. Nothing is invented to fill an edition: widen the period or skip this month.' WHERE id = $1`, [id]);
  const pdf = await renderPdfFor(db, id, cfg).catch(() => null);
  return { mode: 'template' as const, collected, version: r.version, checks: r.checks, listed: cited.length, pages: pdf?.pages ?? null };
}

/**
 * The automatic draft after each finished monthly update run. Returns what it did (for the worker's run record).
 * A run is handled once (newsletter_auto_drafts). Only the most recent unhandled run of the last 35 days gets a draft;
 * older unhandled ones are recorded as superseded.
 */
export async function autoDraftAfterRuns(db: Db) {
  const s = await weeklySettings(db);
  if (!s.schedule.afterMonthlyUpdate) return null;
  // Updates of the whole platform only (an update started for one database feeds the next edition through what it
  // published). Since 25 Nov 2026 the draft waits until the owner has decided every database of the run.
  const runs = (await db.query<{ id: number; finished_at: Date }>(`SELECT r.id::int AS id, r.finished_at FROM mu_runs r WHERE r.status IN ('completed','partial') AND r.finished_at > now() - interval '35 days'
    AND r.options->'datasets' IS NULL AND NOT EXISTS (SELECT 1 FROM newsletter_auto_drafts a WHERE a.run_id = r.id) ORDER BY r.finished_at, r.id`)).rows;
  if (!runs.length) return null;
  const latest = runs.at(-1)!;
  if (!(await approvalsDone(db, latest.id))) return { run: latest.id, waiting_for_approvals: true };
  for (const r of runs.slice(0, -1)) await db.query(`INSERT INTO newsletter_auto_drafts (run_id, outcome, note) VALUES ($1, 'skipped', $2) ON CONFLICT DO NOTHING`, [r.id, `Superseded by monthly update #${latest.id}`]);
  // Claim the run first: a second worker finds the row and does nothing.
  if (!(await db.query(`INSERT INTO newsletter_auto_drafts (run_id, outcome) VALUES ($1, 'drafted') ON CONFLICT DO NOTHING RETURNING run_id`, [latest.id])).rows.length) return null;
  const end = ymd(new Date(latest.finished_at));
  const by = `monthly update #${latest.id}`;
  const open = (await db.query<any>(`SELECT id, status FROM newsletter_editions WHERE cadence = 'monthly' AND status NOT IN ('distributed','archived') ORDER BY created_at DESC LIMIT 1`)).rows[0];
  if (open && ['approved', 'scheduled', 'sending'].includes(open.status)) {
    await db.query(`UPDATE newsletter_auto_drafts SET outcome = 'skipped', edition_id = $2, note = $3 WHERE run_id = $1`, [latest.id, open.id,
      `The open monthly edition is already ${open.status}: it was not changed. Send or archive it, then press "Draft again" to include this update.`]);
    return { run: latest.id, skipped: open.id };
  }
  let id: string, outcome: 'drafted' | 'updated';
  if (open) {
    id = open.id; outcome = 'updated';
    await db.query(`UPDATE newsletter_editions SET mu_run_id = $2, period_end = greatest(period_end, $3::date), updated_at = now() WHERE id = $1`, [id, latest.id, end]);
  } else {
    const p = await monthlyPeriod(db, end);
    id = await createEdition(db, by, { start: p.start, end: p.end, cadence: 'monthly', muRunId: latest.id });
    outcome = 'drafted';
  }
  await db.query(`UPDATE newsletter_auto_drafts SET outcome = $2, edition_id = $3 WHERE run_id = $1`, [latest.id, outcome, id]);
  await db.query(`UPDATE newsletter_editions SET request = 'regenerate', request_by = $2, requested_at = now() WHERE id = $1`, [id, by]);
  log('info', 'newsletter: monthly draft requested after a monthly update', { component: 'newsletter', run: latest.id, edition: id, outcome });
  return { run: latest.id, edition: id, outcome };
}

/** The optional calendar preparation (schedule.monthDay at prepareAt, UTC): once per month, for the period up to yesterday. */
export async function monthDayDue(db: Db, now = new Date()) {
  const s = (await weeklySettings(db)).schedule;
  if (!s.monthDay || now.getUTCDate() !== s.monthDay) return null;
  const [h, m] = s.prepareAt.split(':').map(Number);
  if (now.getUTCHours() * 60 + now.getUTCMinutes() < h! * 60 + m!) return null;
  const yesterday = ymd(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1)));
  const exists = (await db.query(`SELECT 1 FROM newsletter_editions WHERE cadence = 'monthly' AND created_at >= date_trunc('day', $1::timestamptz) AND created_by = 'schedule'`, [now.toISOString()])).rows.length;
  if (exists) return null;
  return monthlyPeriod(db, yesterday);
}
