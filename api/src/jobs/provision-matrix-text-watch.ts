// AI Law Provision Matrix, changes over time (S2): the two monthly steps that notice a changed text and queue a re-code
// (docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §2.6). Package P2: the steps are in the monthly plan
// (jobs/monthly-update.ts); the work is in modules/datasets/law-provisions/signals.ts. The signatures below are the
// contract with monthly-update.ts.
//
//   provision-matrix-text-watch (phase 2, after law-recheck), for each CURRENT text version:
//     file_hash_changed    fetch source_url through the shared fetcher, normalise as at saving, compare sha256 with
//                          lpm_text_files (a different hash is a signal, not a conclusion);
//     scheduled_change     next_change_on <= today;
//     amendment_check_due  amendment_check_result = 'not_completed', or amendment_check_on older than the target's interval;
//     record_changed / relationship_added   the flags migration 342 already sets, copied as signals.
//   provision-matrix-text-queue (phase 4, after change-detect): document_changed signals from chg_changes (read in SQL
//     only, rule R4); then every law with a new signal gets or keeps ONE open lpm_recode_tasks row.
// No AI. Nothing is published here: signals are append-only rows, tasks are decided by a person.
import type { Db } from '../db.js';
import type { Fetcher } from '../core/http.js';
import { queueTasks, registerTextWatches, signalsFromChanges, watchTexts } from '../modules/datasets/law-provisions/signals.js';

export const TEXT_WATCH_STEP = 'provision-matrix-text-watch';
export const TEXT_QUEUE_STEP = 'provision-matrix-text-queue';
export const TEXT_WATCH_TARGET = 'law-text-versions';

export interface TextWatchDeps { db: Db; /** the monthly run the signals are stamped with */ runId: number; fetcher?: Fetcher; now: Date }
/** Same shape as StepResult of jobs/monthly-update.ts (kept apart so that this file does not import the cycle). */
export interface TextWatchResult { summary: string; counts?: Record<string, number>; notes?: string[]; errors?: string[]; raw?: unknown }

const figures = async (db: Db) => (await db.query<{ current_texts: number; open_tasks: number; awaiting_coding: number; candidates: number }>(`SELECT
    (SELECT count(*)::int FROM lpm_text_versions WHERE is_current) AS current_texts,
    (SELECT count(*)::int FROM lpm_recode_tasks WHERE status NOT IN ('no_text_change','done')) AS open_tasks,
    (SELECT count(*)::int FROM lpm_recode_tasks WHERE status = 'awaiting_coding') AS awaiting_coding,
    (SELECT count(*)::int FROM lpm_cell_versions WHERE state = 'candidate') AS candidates`)).rows[0]!;

/** Step provision-matrix-text-watch: signals only (a person decides each). */
export async function runTextWatch(d: TextWatchDeps): Promise<TextWatchResult> {
  const w = await registerTextWatches(d.db);
  const r = await watchTexts(d.db, { runId: d.runId, fetcher: d.fetcher, now: d.now });
  const c = r.counts;
  return { summary: `${c.current_texts} current text version(s) read again: ${c.signals} new signal(s) (${c.file_hash_changed} text differs from the saved copy, ${c.scheduled_change} enacted change due, ${c.amendment_check_due} amendment check due, ${c.record_changed + c.relationship_added} record changes); ${c.unreachable} address(es) did not answer. Nothing is changed or published here.`,
    counts: { ...c, watches_added: w.added }, notes: c.unreachable ? [`${c.unreachable} official address(es) could not be read this month; they are read again next month.`] : [], errors: r.errors.slice(0, 50), raw: r.signals.map((s) => ({ law: s.law_id, kind: s.kind, detail: s.detail })) };
}

/** Step provision-matrix-text-queue: change detection's findings become signals; every law with a new signal gets or keeps ONE task. */
export async function runTextQueue(d: TextWatchDeps): Promise<TextWatchResult> {
  const sig = await signalsFromChanges(d.db, { runId: d.runId, now: d.now });
  const q = await queueTasks(d.db, { runId: d.runId });
  const f = await figures(d.db);
  return { summary: `${sig.length} document change(s) became signals; ${q.laws_with_signals} law(s) with new signals (${q.tasks_opened} task(s) opened, ${q.tasks_kept} kept). ${f.open_tasks} re-code task(s) open, ${f.awaiting_coding} waiting for coding, ${f.candidates} candidate answer version(s) waiting for review.`,
    counts: { document_changed: sig.length, laws_with_signals: q.laws_with_signals, tasks_opened: q.tasks_opened, tasks_kept: q.tasks_kept, tasks_open: f.open_tasks, tasks_awaiting_coding: f.awaiting_coding, candidate_versions: f.candidates },
    notes: f.candidates > 0 ? ['Candidate answer versions wait for a person in Law & Standards → Provision Matrix → History.'] : [] };
}
