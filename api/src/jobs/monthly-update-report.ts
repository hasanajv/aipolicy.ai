// The run report of a monthly update (docs/MONTHLY-UPDATE.md §4): per dataset, in plain English — sources tried,
// read and failed (with the reason), new candidates, proposed changes, possible duplicates, items waiting for review
// and errors — with links into the review lists; the e-mail notice. Counts are read from each dataset's own tables
// for the run's time window (rows created since the run started), so they hold whatever any step created; nothing
// here writes a dataset row.
import type { Db } from '../db.js';
import type { Config } from '../config.js';
import type { Mailer } from '../mailer.js';
import { log } from '../core/log.js';
import type { SourceRow, StepResult } from './monthly-update.js';
import { TARGETS, type TargetDef } from '../modules/targets/registry.js';
import { databaseOf, groupOf, memberOf } from '../modules/datasets/grouping.js';

/**
 * The datasets of the monthly update (docs/DATASETS.md), in the order of the Phase 1 grouping (owner, 7 Dec 2026;
 * modules/datasets/grouping.ts): the 8 databases in their 4 groups, each part of a merged database under its database's
 * name ("<database>: <part>"). Ids, links and notes are unchanged; only the names and the order follow the grouping.
 */
const MU_ENTRIES: { id: string; links: { label: string; href: string }[]; note?: string }[] = [
  { id: 'bias-registry', links: [{ label: 'Case queue', href: '#/reports' }], note: 'Nothing is collected: reports come only from people, through the website and the app. Shown for its review queue.' },
  { id: 'incident-map', links: [{ label: 'Incident Map: candidates and cases', href: '#/incident-map' }] },
  { id: 'evaluations', links: [{ label: 'Evaluations', href: '#/observatory/evaluations' }] },
  { id: 'accountability', links: [{ label: 'AI Remedy Database', href: '#/observatory/accountability' }] },
  { id: 'law-and-standards', links: [{ label: 'Verify (proposals)', href: '#/hub/verify' }, { label: 'Change detection', href: '#/changes' }] },
  { id: 'enforcement', links: [{ label: 'Enforcement & Litigation', href: '#/observatory/enforcement' }] },
  { id: 'standards-implementation', links: [{ label: 'Standards Implementation', href: '#/observatory/standards-implementation' }] },
  { id: 'algorithm-register', links: [{ label: 'Apply the refresh (Databases: updates)', href: '#/databases' }, { label: 'Algorithm Register', href: '#/hub/register' }],
    note: 'Compared only: the register\'s changes become public when a refresh is applied, so the monthly update does not apply it. A person applies it in Settings → Databases: updates.' },
  { id: 'impact-assessments', links: [{ label: 'Impact Assessments', href: '#/observatory/impact-assessments' }] },
  { id: 'governance-implementation', links: [{ label: 'Governance Implementation (proposals)', href: '#/governance' }] },
];
/** A dataset's name in the run report: its database's approved name, or "<database>: <part>" for a part of a merged database. */
export function monthlyNameOf(id: string): string {
  const d = databaseOf(id), m = memberOf(id);
  if (!d || !m) return id;
  return d.members.length === 1 ? d.name : `${d.name}: ${m.label}`;
}
const rank = (id: string) => { const d = databaseOf(id); return d ? d.number * 10 + d.members.findIndex((m) => m.id === id) : 1000; };
export const MU_DATASETS: { id: string; name: string; group: string | null; links: { label: string; href: string }[]; note?: string }[] = MU_ENTRIES
  .map((e) => ({ ...e, name: monthlyNameOf(e.id), group: groupOf(e.id)?.heading ?? null }))
  .sort((a, b) => rank(a.id) - rank(b.id));
const OBS = ['enforcement', 'impact-assessments', 'evaluations', 'standards-implementation', 'accountability'];
/**
 * Every other target a monthly run works (Target Registry, `run: true`): the observatories' trackers and the Provision
 * Matrix targets. They are DERIVED from the registry, never typed again, so a newly registered tracker is reported per
 * target from its first run (release verification of 1 Dec 2026: the report listed ten databases while the run worked
 * twenty-five targets; the trackers were only inside one platform step).
 */
export const REGISTRY_REPORT_TARGETS: readonly TargetDef[] = TARGETS.filter((t) => t.run && !MU_DATASETS.some((d) => d.id === t.id));
/** Every target a run reports on, in report order: the databases first, then the trackers and the matrix targets. */
export const REPORT_TARGET_IDS: readonly string[] = [...MU_DATASETS.map((d) => d.id), ...REGISTRY_REPORT_TARGETS.map((t) => t.id)];
interface RunJob { id: number; type: string; status: string; error: string | null; stats: any; source_id: string | null; name: string | null; dead: boolean }
/** A collector job's outcome as a source row (the same reading as the step's own list in jobs/monthly-update.ts). */
function jobSource(j: RunJob): SourceRow {
  const id = j.source_id ?? `job ${j.id}`, name = j.name ?? id;
  if (j.status === 'succeeded') {
    const st = j.stats ?? {};
    if (st.ok === false) return { id, name, ok: false, reason: `${st.error_class ?? 'failed'}${st.error ? `: ${String(st.error).slice(0, 200)}` : ''}` };
    return { id, name, ok: true, items: st.items ?? st.items_listed ?? null, new: st.created ?? st.new_instruments ?? null };
  }
  if (j.status === 'failed') return { id, name, ok: false, reason: `${j.dead ? 'dead letter after its last attempt' : 'failed'}: ${(j.error ?? '').slice(0, 200)}` };
  if (j.status === 'cancelled') return { id, name, ok: false, reason: 'cancelled' };
  return { id, name, ok: null, reason: j.status === 'queued' ? 'queued (a retry may be waiting)' : j.status };
}

const n = async (db: Db, sql: string, p: unknown[] = []) => Number((await db.query<{ n: number }>(sql, p)).rows[0]?.n ?? 0);
const plural = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;

/** Published records per dataset (the public state the run must leave as it found it). */
export async function publishedCounts(db: Db): Promise<Record<string, number>> {
  const out: Record<string, number> = {
    'law-and-standards': await n(db, `SELECT count(*)::int AS n FROM intel_records WHERE state = 'published' AND deleted_at IS NULL`),
    'incident-map': await n(db, `SELECT count(*)::int AS n FROM im_cases WHERE state = 'published'`),
    'algorithm-register': await n(db, `SELECT count(*)::int AS n FROM algo_systems WHERE withdrawn_at IS NULL AND hidden_at IS NULL`),
    'bias-registry': await n(db, `SELECT count(*)::int AS n FROM reports WHERE status = 'published'`),
    'governance-implementation': await n(db, `SELECT count(*)::int AS n FROM gov_observations WHERE review_state = 'confirmed'`),
  };
  for (const r of (await db.query<{ dataset: string; n: number }>(`SELECT dataset, count(*)::int AS n FROM obs_records WHERE state = 'published' GROUP BY dataset`)).rows) out[r.dataset] = r.n;
  for (const d of OBS) out[d] ??= 0;
  return out;
}
const openReview = async (db: Db) => Object.fromEntries((await db.query<{ dataset: string; n: number }>(`SELECT dataset, sum(item_count)::int AS n FROM rev_tasks WHERE state <> 'resolved' GROUP BY dataset`)).rows.map((r) => [r.dataset, r.n]));

export async function takeBaseline(db: Db) {
  return { at: new Date().toISOString(), published: await publishedCounts(db), awaiting_review: await openReview(db) };
}

interface DatasetReport {
  id: string; name: string; group: string | null; note: string | null;
  sources: { tried: number; succeeded: number; failed: number; waiting: number; failures: { id: string; name: string; reason: string }[]; not_collected: { id: string; name: string; reason: string }[] };
  new_candidates: number; proposed_changes: number; relationships_proposed: number; duplicates: number; awaiting_review: number; awaiting_review_new: number;
  published_at_start: number; published_now: number; errors: string[]; steps: { key: string; label: string; status: string; summary: string }[];
  links: { label: string; href: string }[]; summary: string;
}
export interface RunReport {
  run_id: number; status: 'completed' | 'partial' | 'failed' | 'cancelled'; generated_at: string; requested_by: string; started_at: string | null; finished_at: string | null;
  published_by_this_run: 0; scope: string[] | null; ai: { paused: boolean; waiting: { key: string; label: string; note: string }[] };
  totals: { sources_tried: number; sources_succeeded: number; sources_failed: number; new_candidates: number; proposed_changes: number; duplicates: number; awaiting_review: number; errors: number };
  datasets: DatasetReport[];
  platform: { steps: { key: string; label: string; status: string; summary: string }[]; source_suggestions: number; errors: string[] };
  steps: { seq: number; key: string; phase: number; phase_label: string; dataset: string | null; label: string; status: string; summary: string; started_at: string | null; finished_at: string | null; error: string | null }[];
  text: string[];
}

const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());

export async function buildReport(db: Db, runId: number): Promise<RunReport> {
  const run = (await db.query<any>(`SELECT id::int AS id, status, requested_by, requested_at, started_at, finished_at, ai_paused, baseline, options FROM mu_runs WHERE id = $1`, [runId])).rows[0];
  if (!run) throw new Error('monthly update run not found');
  const since = run.started_at ?? run.requested_at;
  const steps = (await db.query<any>(`SELECT seq, key, phase, phase_label, dataset, label, kind, status, result, started_at, finished_at, error FROM mu_steps WHERE run_id = $1 ORDER BY seq`, [runId])).rows;
  const names = new Map((await db.query<{ id: string; name: string }>(`SELECT id, name FROM ds_datasets`)).rows.map((r) => [r.id, r.name]));
  const published = await publishedCounts(db);
  const review = await openReview(db);
  const reviewNew = Object.fromEntries((await db.query<{ dataset: string; n: number }>(`SELECT dataset, sum(item_count)::int AS n FROM rev_tasks WHERE state <> 'resolved' AND first_seen_at >= $1 GROUP BY dataset`, [since])).rows.map((r) => [r.dataset, r.n]));
  const byDataset = async (sql: string) => Object.fromEntries((await db.query<{ dataset: string; n: number }>(sql, [since])).rows.map((r) => [r.dataset, r.n]));
  const dupes = await byDataset(`SELECT dataset, count(*)::int AS n FROM dd_candidates WHERE state = 'open' AND first_seen_at >= $1 GROUP BY dataset`);
  const suggestions = await byDataset(`SELECT dataset, count(*)::int AS n FROM chg_suggestions WHERE created_at >= $1 AND proposal_id IS NULL AND state = 'open' GROUP BY dataset`);
  const obsCandidates = await byDataset(`SELECT dataset, count(*)::int AS n FROM obs_records WHERE state = 'candidate' AND created_at >= $1 GROUP BY dataset`);
  const obsLinks = await byDataset(`SELECT o.dataset, count(*)::int AS n FROM obs_links l JOIN obs_records o ON o.id = l.record_id WHERE l.state = 'proposed' AND l.created_at >= $1 GROUP BY o.dataset`);
  const rels = await byDataset(`SELECT coalesce(e.dataset, o.dataset, 'other') AS dataset, count(*)::int AS n FROM rel_relationships r JOIN rel_end_types e ON e.code = r.from_type
      LEFT JOIN obs_records o ON r.from_type = 'obs_records' AND o.id = r.from_id WHERE r.status = 'proposed' AND r.proposed_at >= $1 GROUP BY 1`);
  const lsCreate = await n(db, `SELECT count(*)::int AS n FROM intel_proposals WHERE action = 'create' AND status IN ('pending','needs_research') AND created_at >= $1`, [since]);
  const lsUpdate = await n(db, `SELECT count(*)::int AS n FROM intel_proposals WHERE action = 'update' AND status IN ('pending','needs_research') AND created_at >= $1`, [since]);
  const imNew = await n(db, `SELECT count(*)::int AS n FROM im_candidates WHERE state = 'new' AND fetched_at >= $1`, [since]);
  const govNew = await n(db, `SELECT count(*)::int AS n FROM gov_observations WHERE review_state = 'proposed' AND created_at >= $1`, [since]);
  const srcSuggestions = await n(db, `SELECT ((SELECT count(*) FROM src_suggestions WHERE created_at >= $1) + (SELECT count(*) FROM intel_source_suggestions WHERE created_at >= $1))::int AS n`, [since]);
  const register = steps.find((s) => s.key === 'register-compare')?.result as StepResult | undefined;

  const shortStep = (s: any) => ({ key: s.key, label: s.label, status: s.status, summary: (s.result as StepResult)?.summary ?? '' });
  // An update started for some databases only (migration 264) reports on those databases.
  const scope: string[] | null = Array.isArray(run.options?.datasets) ? run.options.datasets : null;
  const datasets: DatasetReport[] = MU_DATASETS.filter((d) => !scope || scope.includes(d.id)).map((d) => {
    const own = steps.filter((s) => s.dataset === d.id && s.kind !== 'ai');
    const rows: SourceRow[] = own.flatMap((s) => (s.result as StepResult)?.sources ?? []);
    const tally = own.reduce((t, s) => { const x = (s.result as StepResult)?.tally; if (x) { t.tried += x.tried; t.ok += x.ok; t.failed += x.failed; t.pending += x.pending; } return t; }, { tried: 0, ok: 0, failed: 0, pending: 0 });
    const errors = own.flatMap((s) => [...((s.result as StepResult)?.errors ?? []), ...(s.status === 'failed' && !(s.result as StepResult)?.errors?.length && s.error ? [s.error] : [])].map((e: string) => `${s.label.split(':')[0]}: ${e}`));
    const timedOut = own.filter((s) => s.status === 'timed_out').map((s) => `${s.label.split(':')[0]}: stopped waiting at its time limit (still finishing in the background)`);
    const newCandidates = d.id === 'law-and-standards' ? lsCreate : d.id === 'incident-map' ? imNew : d.id === 'governance-implementation' ? govNew
      : d.id === 'algorithm-register' ? Number(register?.counts?.new_entries ?? 0) : Number(obsCandidates[d.id] ?? 0);
    const proposed = d.id === 'law-and-standards' ? lsUpdate + Number(suggestions[d.id] ?? 0)
      : d.id === 'algorithm-register' ? Number(register?.counts?.changed ?? 0) + Number(register?.counts?.withdrawn ?? 0) + Number(register?.counts?.restored ?? 0) + Number(suggestions[d.id] ?? 0)
      : Number(suggestions[d.id] ?? 0);
    const relationships = Number(rels[d.id] ?? 0) + Number(obsLinks[d.id] ?? 0);
    const awaiting = Number(review[d.id] ?? 0);
    const r: DatasetReport = {
      id: d.id, name: d.name, group: d.group, note: d.note ?? null,
      sources: { tried: tally.tried, succeeded: tally.ok, failed: tally.failed, waiting: tally.pending,
        failures: rows.filter((x) => x.ok === false).slice(0, 200).map((x) => ({ id: x.id, name: x.name, reason: x.reason ?? 'failed' })),
        not_collected: own.flatMap((s) => (s.result as StepResult)?.not_collected ?? []) },
      new_candidates: newCandidates, proposed_changes: proposed, relationships_proposed: relationships, duplicates: Number(dupes[d.id] ?? 0),
      awaiting_review: awaiting, awaiting_review_new: Number(reviewNew[d.id] ?? 0),
      published_at_start: Number(run.baseline?.published?.[d.id] ?? 0), published_now: Number(published[d.id] ?? 0),
      errors: [...errors, ...timedOut], steps: own.map(shortStep),
      links: [{ label: 'Review list for this dataset', href: `#/review?dataset=${encodeURIComponent(d.id)}` }, ...d.links, ...(Number(dupes[d.id] ?? 0) ? [{ label: 'Possible duplicates', href: '#/duplicates' }] : []),
        ...(relationships ? [{ label: 'Relationships to confirm', href: '#/relationships' }] : [])],
      summary: '',
    };
    r.summary = datasetSentence(r, d.id);
    return r;
  });
  // The trackers and the Provision Matrix targets (REGISTRY_REPORT_TARGETS): each with the outcome of its own collector
  // jobs of this run. A collector job type can serve several trackers (one source feeds them all): each of them lists
  // it, the note says so, and the totals below count every job once.
  const wanted = REGISTRY_REPORT_TARGETS.filter((t) => !scope || scope.includes(t.id));
  const jobTypes = [...new Set(wanted.flatMap((t) => (t.collector.kind === 'jobs' ? t.collector.jobTypes : [])))];
  const runJobs = !jobTypes.length ? [] : (await db.query<RunJob>(`SELECT j.id::int AS id, j.type, j.status, j.error, j.stats, j.payload->>'source_id' AS source_id, s.name, j.dead_at IS NOT NULL AS dead
      FROM intel_jobs j LEFT JOIN src_sources s ON s.id = j.payload->>'source_id'
      WHERE j.type = ANY($1::text[]) AND (j.idempotency_key LIKE $2 OR j.payload @> $3::jsonb) ORDER BY j.id`, [jobTypes, `%:run-${runId}`, JSON.stringify({ monthly_update: runId })])).rows;
  const stamped = async (table: string) => n(db, `SELECT count(*)::int AS n FROM ${table} WHERE run_id = $1`, [runId]).catch(() => 0);
  const matrixNew: Record<string, number> = { 'law-provision-matrix': await stamped('lpm_cells'), 'law-thresholds': await stamped('lpm_threshold_values') };
  const collectStep = (t: TargetDef) => (t.collector.kind === 'jobs' || t.collector.kind === 'step' ? steps.find((s) => s.key === (t.collector as { step: string }).step) : undefined);
  for (const t of wanted) {
    const types = t.collector.kind === 'jobs' ? t.collector.jobTypes : [];
    const rows = runJobs.filter((j) => types.includes(j.type)).map(jobSource);
    const own = steps.filter((s) => s.dataset === t.id && s.kind !== 'ai');
    const step = collectStep(t);
    const shared = REGISTRY_REPORT_TARGETS.filter((o) => o.id !== t.id && o.collector.kind === 'jobs' && o.collector.jobTypes.some((x) => types.includes(x))).map((o) => names.get(o.id) ?? o.label);
    const stepBad = step && ['failed', 'timed_out', 'cancelled'].includes(step.status) && !own.includes(step);
    const errors = [...own.flatMap((s) => [...((s.result as StepResult)?.errors ?? []), ...(s.status === 'failed' && !(s.result as StepResult)?.errors?.length && s.error ? [s.error] : [])].map((e: string) => `${s.label.split(':')[0]}: ${e}`)),
      ...(stepBad ? [`${step.label.split(':')[0]}: ${step.status === 'failed' ? step.error ?? 'failed' : step.status === 'timed_out' ? 'stopped waiting at its time limit (still finishing in the background)' : 'cancelled'}`] : [])];
    const relationships = Number(rels[t.id] ?? 0) + Number(obsLinks[t.id] ?? 0);
    const r: DatasetReport = {
      id: t.id, name: names.get(t.id) ?? t.label, group: null,
      note: [types.length ? null : t.collector.kind === 'step' ? 'No sources of its own are read: a step of the run checks it.' : 'No collector: items come from a person\'s entry.',
        shared.length ? `Its sources are read once for ${shared.join(', ')} as well: the same sources are listed there, and the totals count them once.` : null,
        step && !step.dataset ? `Collected by the step “${step.label.split(':')[0]}”.` : null].filter(Boolean).join(' ') || null,
      sources: { tried: rows.length, succeeded: rows.filter((x) => x.ok === true).length, failed: rows.filter((x) => x.ok === false).length, waiting: rows.filter((x) => x.ok === null).length,
        failures: rows.filter((x) => x.ok === false).slice(0, 200).map((x) => ({ id: x.id, name: x.name, reason: x.reason ?? 'failed' })), not_collected: [] },
      new_candidates: t.kind === 'matrix' ? Number(matrixNew[t.id] ?? 0) : Number(obsCandidates[t.id] ?? 0), proposed_changes: Number(suggestions[t.id] ?? 0), relationships_proposed: relationships,
      duplicates: Number(dupes[t.id] ?? 0), awaiting_review: Number(review[t.id] ?? 0), awaiting_review_new: Number(reviewNew[t.id] ?? 0),
      published_at_start: Number(run.baseline?.published?.[t.id] ?? 0), published_now: Number(published[t.id] ?? 0),
      errors, steps: own.map(shortStep),
      links: [{ label: 'Review list for this dataset', href: `#/review?dataset=${encodeURIComponent(t.id)}` }, { label: t.kind === 'matrix' ? 'Monthly update' : 'Workspace', href: t.kind === 'matrix' ? '#/monthly-update' : `#/db/${t.id}` },
        ...(Number(dupes[t.id] ?? 0) ? [{ label: 'Possible duplicates', href: '#/duplicates' }] : []), ...(relationships ? [{ label: 'Relationships to confirm', href: '#/relationships' }] : [])],
      summary: '',
    };
    r.summary = datasetSentence(r, t.id);
    datasets.push(r);
  }
  const registryIds = new Set(wanted.map((t) => t.id));
  const jobTally = runJobs.map(jobSource);
  const platformSteps = steps.filter((s) => !s.dataset && s.kind !== 'ai' && s.key !== 'report');
  const aiWaiting = steps.filter((s) => s.kind === 'ai').map((s) => ({ key: s.key, label: s.label, note: s.status === 'waiting_for_ai' ? 'Waiting for the AI switch' : (s.result as StepResult)?.summary ?? '' }));
  const others = steps.filter((s) => s.key !== 'report');
  const bad = (s: any) => ['failed', 'timed_out', 'cancelled'].includes(s.status);
  const collect = others.filter((s) => s.kind === 'collect');
  const status: RunReport['status'] = run.status === 'cancelling' || run.status === 'cancelled' ? 'cancelled' : collect.length && collect.every(bad) ? 'failed' : others.some(bad) ? 'partial' : 'completed';
  // Sources: the databases' own, plus every tracker collector job once (a job shared by several trackers is one source read).
  const totals = datasets.reduce((t, d) => ({ sources_tried: t.sources_tried + (registryIds.has(d.id) ? 0 : d.sources.tried), sources_succeeded: t.sources_succeeded + (registryIds.has(d.id) ? 0 : d.sources.succeeded),
    sources_failed: t.sources_failed + (registryIds.has(d.id) ? 0 : d.sources.failed),
    new_candidates: t.new_candidates + d.new_candidates, proposed_changes: t.proposed_changes + d.proposed_changes, duplicates: t.duplicates + d.duplicates, awaiting_review: t.awaiting_review + d.awaiting_review, errors: t.errors + d.errors.length }),
  { sources_tried: jobTally.length, sources_succeeded: jobTally.filter((x) => x.ok === true).length, sources_failed: jobTally.filter((x) => x.ok === false).length,
    new_candidates: 0, proposed_changes: 0, duplicates: 0, awaiting_review: 0, errors: 0 });
  const platformErrors = platformSteps.flatMap((s) => ((s.result as StepResult)?.errors ?? (s.status === 'failed' && s.error ? [s.error] : [])).map((e: string) => `${s.label.split(':')[0]}: ${e}`));
  const label = { completed: 'finished', partial: 'finished with problems', failed: 'failed', cancelled: 'was cancelled' }[status];
  const text = [
    `Monthly update #${runId}, started by ${run.requested_by}, ${label}.`,
    scope ? `This update was started for ${datasets.map((d) => d.name).join(', ')} only; the other databases were not read.` : '',
    `${plural(totals.sources_tried, 'source')} tried ${scope ? 'in this update' : `across the ${datasets.length} databases and trackers`}: ${totals.sources_succeeded} read, ${totals.sources_failed} failed. ${plural(totals.new_candidates, 'new candidate')} and ${plural(totals.proposed_changes, 'proposed change')} were found; ${plural(totals.duplicates, 'possible duplicate')} were proposed. ${plural(totals.awaiting_review, 'item')} now wait for review.`,
    'Nothing was published by this update. Every new or changed item waits in its review queue for a person; the Algorithm Register was compared, not refreshed.',
    aiWaiting.length ? (run.ai_paused ? `AI is paused, so ${plural(aiWaiting.length, 'AI step')} did not run (waiting for the AI switch): ${aiWaiting.map((a) => a.label).join('; ')}.` : `AI steps are never run by a monthly update: ${aiWaiting.map((a) => a.label).join('; ')}.`) : '',
    ...datasets.map((d) => `${d.name}: ${d.summary}`),
    srcSuggestions ? `${plural(srcSuggestions, 'new source suggestion')} wait in Suggested sources (nothing found is collected or trusted on its own).` : '',
    ...platformErrors.map((e) => `Problem: ${e}`),
  ].filter(Boolean);
  return {
    run_id: runId, status, generated_at: new Date().toISOString(), requested_by: run.requested_by, started_at: iso(run.started_at), finished_at: iso(run.finished_at),
    published_by_this_run: 0, scope, ai: { paused: !!run.ai_paused, waiting: aiWaiting }, totals, datasets,
    platform: { steps: platformSteps.map(shortStep), source_suggestions: srcSuggestions, errors: platformErrors },
    steps: steps.map((s) => ({ seq: s.seq, key: s.key, phase: s.phase, phase_label: s.phase_label, dataset: s.dataset, label: s.label, status: s.status, summary: (s.result as StepResult)?.summary ?? '', started_at: iso(s.started_at), finished_at: iso(s.finished_at), error: s.error })),
    text,
  };
}

function datasetSentence(r: DatasetReport, id: string) {
  const parts: string[] = [];
  if (id === 'bias-registry') parts.push('no sources are read (reports come from people)');
  else if (r.sources.tried) parts.push(`${plural(r.sources.tried, 'source')} tried, ${r.sources.succeeded} read, ${r.sources.failed} failed${r.sources.waiting ? `, ${r.sources.waiting} still waiting` : ''}`);
  else if (id === 'governance-implementation') parts.push('values proposed from the platform\'s published data (no sources read)');
  else parts.push('no source was read automatically');
  parts.push(id === 'algorithm-register' ? `${plural(r.new_candidates, 'new entry', 'new entries')} and ${plural(r.proposed_changes, 'change')} found in the official registers (not applied)` : `${plural(r.new_candidates, 'new candidate')}, ${plural(r.proposed_changes, 'proposed change')}`);
  if (r.relationships_proposed) parts.push(`${plural(r.relationships_proposed, 'relationship')} proposed`);
  if (r.duplicates) parts.push(`${plural(r.duplicates, 'possible duplicate')}`);
  parts.push(`${plural(r.awaiting_review, 'item')} waiting for review${r.awaiting_review_new ? ` (${r.awaiting_review_new} new)` : ''}`);
  if (r.errors.length) parts.push(plural(r.errors.length, 'error'));
  return `${parts.join('; ')}.`;
}

/**
 * The owner's notice at the end of a run: an e-mail to the person who started it when an e-mail service is configured
 * (SMTP_URL), otherwise a log line. The address is never stored or logged; the mail holds counts and links only.
 */
export async function sendNotice(db: Db, deps: { cfg: Config; mail?: Mailer | null }, runId: number, report: RunReport) {
  const at = new Date().toISOString();
  const configured = !!deps.cfg.mail?.smtpUrl && !!deps.mail;
  if (!configured) {
    log('info', 'monthly update finished; e-mail notice not sent: no e-mail service configured (SMTP_URL)', { component: 'monthly-update', run: runId, status: report.status });
    return { channel: 'log', sent: false, at, reason: 'no e-mail service configured' };
  }
  const to = (await db.query<{ email: string }>(`SELECT s.email FROM mu_runs r JOIN staff_users s ON s.id = r.requested_by_id WHERE r.id = $1 AND s.active`, [runId])).rows[0]?.email;
  if (!to) { log('info', 'monthly update finished; no active staff account to notify', { component: 'monthly-update', run: runId }); return { channel: 'log', sent: false, at, reason: 'no active account to notify' }; }
  const base = (process.env.ADMIN_PUBLIC_URL ?? `${deps.cfg.publicSiteUrl.replace(/\/$/, '')}/admin/`).replace(/#.*$/, '');
  const text = [...report.text, '', `Open the report: ${base}#/monthly-update/${runId}`, '', 'This notice lists counts only; the items themselves are in the admin panel.'].join('\n');
  try {
    await deps.mail!({ to, subject: `aipolicy monthly update #${runId}: ${report.status === 'completed' ? 'finished' : report.status === 'partial' ? 'finished with problems' : report.status}`, text });
    return { channel: 'email', sent: true, at };
  } catch (e) {
    log('warn', 'monthly update: e-mail notice failed', { component: 'monthly-update', run: runId, error: (e as Error).name });
    return { channel: 'email', sent: false, at, reason: 'the e-mail service refused the message' };
  }
}
