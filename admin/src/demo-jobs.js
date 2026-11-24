// Demo backend for the automation control centre (#/jobs).
// SAMPLE DATA ONLY: every run, count, error and cost below is an invented sample figure for the demo build; nothing
// runs, nothing is queued and nothing is saved (reload resets it). The job names and schedules mirror the real
// catalogue (api/src/worker.ts) so the screens look as they will; the real data come from GET /admin/api/jobs.

const ago = (min) => new Date(Date.now() - min * 60_000).toISOString();
const ahead = (min) => new Date(Date.now() + min * 60_000).toISOString();
const DATASET = { 'law-and-standards': 'Law & Standards', 'algorithm-register': 'Algorithm Register', 'incident-map': 'AI Incident Map', 'bias-registry': 'Bias Registry', news: 'AI Policy News', weekly: 'aipolicy Monthly' };
const CODE_NOTE = 'This schedule is defined in the code (api/src/worker.ts) and changes only with a release. It can be paused here.';
const QUEUE_NOTE = 'Jobs of this type are added to the queue by other jobs or by hand; there is no schedule of its own.';

let seq = 1;
const run = (table, o) => ({ source_table: table, run_id: String(o.run_id ?? seq++), at: o.at, started_at: o.at, finished_at: o.dur == null ? null : new Date(new Date(o.at).getTime() + o.dur * 1000).toISOString(),
  duration_s: o.dur ?? null, status: o.status ?? 'succeeded', processed: o.p ?? null, created: o.c ?? null, updated: o.u ?? null, rejected: o.r ?? null, errors: o.e ?? 0, retries: o.retries ?? 0,
  error: o.error ?? null, cost_usd: 0, triggered_by: o.by ?? null, period: o.period ?? null });

// [kind, name, label, dataset, area, schedule, scheduleSource, nextMin, runs(table, …)]
const JOBS = [
  ['worker', 'news', 'AI Policy News: crawl, assess, select and write', 'news', 'news', 'Every 10 minutes (each source at its own frequency)', 'code', 6, 'B', [run('job_runs', { at: ago(4), dur: 212, p: 31, c: 9 })]],
  ['worker', 'news-publish', 'AI Policy News: publish scheduled articles', 'news', 'news', 'Every minute', 'code', 1, 'A', [run('job_runs', { at: ago(1), dur: 1, p: 0 })]],
  ['worker', 'hub', 'Intelligence Hub: crawl and process', 'law-and-standards', 'hub', 'Every 5 minutes (works the job queue for up to 4 minutes)', 'code', 3, 'B', [run('job_runs', { at: ago(2), dur: 240, p: 18 })]],
  ['worker', 'hub-schedule', 'Intelligence Hub: schedule source crawls', 'law-and-standards', 'hub', 'Every 30 minutes (each source at its own frequency)', 'code', 22, 'A', [run('job_runs', { at: ago(8), dur: 3, c: 12 })]],
  ['worker', 'hub-monthly', 'Intelligence Hub: monthly monitoring run', 'law-and-standards', 'hub', 'Every minute (starts the run for the previous month once, on the configured day and hour)', 'setting', 60 * 24 * 12, 'B',
    [run('intel_verification_runs', { at: ago(60 * 24 * 17), dur: 3 * 3600, p: 118, c: 14, u: 22, e: 0, period: '2026-10', by: 'scheduler' })]],
  ['worker', 'register-monthly', 'Intelligence Hub: Global Algorithm Register monthly refresh', 'algorithm-register', 'hub', 'Every minute (queues the refresh once on the monthly day and hour; no AI)', 'setting', 60 * 24 * 12, 'A',
    [run('algo_runs', { run_id: 41, at: ago(60 * 24 * 17), dur: 1260, status: 'partial', p: 9100, c: 37, u: 112, r: 4, e: 1, period: '2026-10', by: 'scheduler', error: 'Sample: one source answered HTTP 503' })]],
  ['worker', 'incidents-monthly', 'Bias Registry: AI Incident Map monthly check', 'incident-map', 'reports', 'Every minute (queues the check once on the monthly day and hour; no AI; never publishes)', 'setting', 60 * 24 * 12, 'A',
    [run('im_runs', { at: ago(60 * 24 * 17), dur: 840, p: 410, c: 6, u: 120, period: '2026-10', by: 'scheduler' })]],
  ['worker', 'weekly', 'aipolicy Monthly: draft after each monthly update, and send approved editions', 'weekly', 'newsletter', 'Every minute (a draft after each finished monthly update; sending only after approval)', 'setting', 60 * 24 * 4, 'B',
    [run('newsletter_editions', { at: ago(60 * 24 * 3), status: 'waiting', by: 'schedule', period: '2026-11-09' })]],
  ['worker', 'sources-sync', 'Source registry: keep the central list of sources in step', null, 'sources', 'Every hour (no network, no AI)', 'code', 37, 'A',
    [run('job_runs', { at: ago(23), dur: null, status: 'failed', e: 1, error: 'Sample: connection to the database was reset' })]],
  ['worker', 'retention', 'Retention schedule', null, 'automation', 'Daily, 03:30 UTC', 'code', 60 * 9, 'A', [run('job_runs', { at: ago(60 * 15), dur: 14, p: 0 })]],
  ['worker', 'queue', 'Shared job queue: run queued jobs (Run now, registered job types)', null, 'automation', 'Every minute (works the queue for up to 4 minutes)', 'code', 1, 'A', [run('job_runs', { at: ago(1), dur: 2, p: 0 })]],
  ['queue', 'crawl_source', 'Intelligence Hub: crawl one source', 'law-and-standards', 'hub', 'Queued by hub-schedule, the monthly run or the Crawler page', 'queue', 2, 'A',
    [run('intel_jobs', { at: ago(5), dur: 9, p: 24, c: 2, retries: 0, by: 'scheduler' })]],
  ['queue', 'news_cycle', 'AI Policy News: news cycle (normalise, dedupe, assess, select)', 'news', 'news', 'Queued by news', 'queue', 14, 'B',
    [run('intel_jobs', { at: ago(12), dur: 75, p: 140, c: 11, r: 96, retries: 0, by: 'scheduler' })]],
  ['queue', 'worker_run', 'Run a scheduled job now (automation centre)', null, 'automation', 'Queued by other jobs or by hand', 'queue', null, 'A', []],
  ['manual', 'lab-benchmark', 'Research Lab: AI benchmark runs', null, 'experiments', 'Started by hand on a study page (Research Lab)', 'manual', null, 'B', []],
];
const state = new Map(JOBS.map(([kind, name, label, dataset, area, schedule, src, next, cls, runs]) => [`${kind}/${name}`, {
  kind, name, id: `${kind}/${name}`, label, dataset, dataset_label: dataset ? DATASET[dataset] : 'Platform', area, class: cls, schedule, schedule_source: src,
  schedule_note: src === 'code' ? CODE_NOTE : src === 'queue' ? QUEUE_NOTE : src === 'manual' ? 'Started by hand where the work is done (the study page in the Research Lab).' : null,
  paused: false, next_min: next, lock_until: null, runs, run_tables: [runs[0]?.source_table ?? 'job_runs'] }]));
const dead = [{ id: 9001, type: 'crawl_source', dataset: 'law-and-standards', idempotency_key: null, concurrency_key: null, payload: {}, source_id: 'sample-gazette-demo', document_id: null,
  attempts: 3, max_attempts: 3, error: 'Sample: HTTP 403 from the source (access refused)', last_error_class: 'http_4xx', dead_at: ago(300), requested_by: 'scheduler' }];
const limits = [{ key: 'host:example.org', max_running: 2, configured: true, note: 'Sample limit', running: 0, queued: 1, dead: 0, updated_by: 'Valon Hasanaj', updated_at: ago(600) }];
let monthly = { kind: 'monthly', enabled: true, day: 1, hour: 0, note: 'One schedule for the three monthly database updates (Law & Standards, Algorithm Register, Incident Map).' };
let weekly = { kind: 'newsletter', cadence: 'monthly', afterMonthlyUpdate: true, monthDay: null, prepareAt: '05:00', note: 'aipolicy Monthly: a draft after each monthly update (and, if set, on a day of the month at this time, UTC). Sending follows the approval of each edition.' };

const shape = (j, canControl) => {
  const last = j.runs[0] ?? null;
  const deadN = j.kind === 'queue' ? dead.filter((d) => d.type === j.name).length : 0;
  const reason = last && ['failed', 'interrupted', 'dead'].includes(last.status) ? 'The last run failed' : last?.status === 'partial' ? `The last run finished with ${last.errors} error${last.errors === 1 ? '' : 's'}` : deadN ? `${deadN} job${deadN === 1 ? '' : 's'} in the dead letter` : null;
  const { runs: _r, next_min, ...rest } = j;
  return { ...rest, next_run: j.paused || next_min == null ? null : ahead(next_min), last, last_tick: null, status: last?.status ?? 'never', attention: !!reason, attention_reason: reason, dead: deadN, queued: 0, running: 0,
    failed_7d: j.runs.filter((r) => r.status === 'failed').length, runs_7d: j.runs.length, cost_30d_usd: 0, schedule_editable: canControl && j.schedule_source === 'setting',
    controls: { run: canControl && j.kind !== 'manual' && j.name !== 'queue' && !['crawl_source', 'news_cycle', 'worker_run'].includes(j.name), pause: canControl && j.kind !== 'manual', retry: canControl && j.kind !== 'manual' } };
};

export function jobsAttention(canAreas) {
  const list = [...state.values()].filter((j) => canAreas(j.area)).map((j) => shape(j, false)).filter((j) => j.attention);
  return { attention: list.length, failed_jobs: list.filter((j) => j.status === 'failed').length, partial_jobs: list.filter((j) => j.status === 'partial').length, dead_letter: dead.length,
    jobs: list.map((j) => ({ kind: j.kind, name: j.name, label: j.label, reason: j.attention_reason })) };
}

export function jobsDemo({ method, seg, body, me, can, ok, bad, log }) {
  if (seg[0] !== 'jobs') return null;
  if (!can('jobs')) return bad(403, 'not_allowed');
  const admin = ['admin', 'super_admin'].includes(me.accountRole);
  const visible = () => [...state.values()].filter((j) => can(j.area));
  const denied = () => bad(403, 'not_allowed', { message: 'Only admins can change automated jobs.' });
  if (!seg[1] && method === 'GET') {
    const jobs = visible().map((j) => shape(j, admin));
    return ok({ jobs, can_control: admin, totals: { jobs: jobs.length, attention: jobs.filter((j) => j.attention).length, failed: jobs.filter((j) => j.status === 'failed').length, partial: jobs.filter((j) => j.status === 'partial').length,
      dead_letter: dead.length, running: 0, paused: jobs.filter((j) => j.paused).length },
      note: 'Demo: sample jobs and sample figures only; nothing runs in the demo. One list of every automated job: the worker\'s scheduled jobs, the job queue\'s types and jobs started by hand.' });
  }
  if (seg[1] === 'job') {
    const j = state.get(`${seg[2]}/${decodeURIComponent(seg[3] ?? '')}`);
    if (!j || !can(j.area)) return bad(404, 'not_found');
    if (!seg[4] && method === 'GET') return ok({ job: shape(j, admin), history: { items: j.runs, limit: 50, offset: 0 }, schedule_setting: j.schedule_source === 'setting' ? (j.name === 'weekly' ? weekly : monthly) : null,
      dead_letter: dead.filter((d) => d.type === j.name), concurrency: [], error_classes: ['network', 'http_4xx', 'http_5xx', 'robots', 'parse', 'ai_unavailable', 'budget', 'validation', 'worker_lost', 'bug'] });
    if (!admin) return denied();
    if (seg[4] === 'run') { log('queued an automated job to run now (automation centre)', j.label); return ok({ queued: true, message: 'Demo: queued (nothing runs in the demo).' }, 202); }
    if (seg[4] === 'pause') { j.paused = !!body?.paused; log(j.paused ? 'paused an automated job' : 'resumed an automated job', j.label); return ok({ ok: true, paused: j.paused }); }
    if (seg[4] === 'retry-failed') { const n = j.kind === 'queue' ? dead.filter((d) => d.type === j.name).length : 0; if (n) for (let i = dead.length - 1; i >= 0; i--) if (dead[i].type === j.name) dead.splice(i, 1); return ok({ ok: true, retried: n, message: n ? `${n} job${n === 1 ? '' : 's'} from the dead letter queued again (demo).` : 'Demo: nothing to retry.' }); }
    if (seg[4] === 'schedule') {
      if (j.schedule_source !== 'setting') return bad(409, 'code_defined', { message: j.schedule_note });
      if (j.name === 'weekly') weekly = { ...weekly, ...body }; else monthly = { ...monthly, ...body };
      log('changed the schedule of an automated job', j.label);
      return ok({ ok: true, job: shape(j, admin) });
    }
    return bad(404, 'not_found');
  }
  if (seg[1] === 'runs') {
    for (const j of visible()) {
      const r = j.runs.find((x) => x.source_table === seg[2] && x.run_id === decodeURIComponent(seg[3] ?? ''));
      if (r) return ok({ run: { ...r, job_kind: j.kind, job: j.name }, job: { kind: j.kind, name: j.name, label: j.label }, detail: {},
        logs: [{ at: r.started_at, level: 'info', message: 'Sample log line: started' }, ...(r.error ? [{ at: r.finished_at ?? r.started_at, level: 'error', message: r.error }] : []), ...(r.finished_at ? [{ at: r.finished_at, level: 'info', message: 'Sample log line: finished' }] : [])],
        links: r.source_table === 'algo_runs' ? [{ label: 'Algorithm Register: runs and changes', href: '#/hub/register' }] : r.source_table === 'im_runs' ? [{ label: 'Incident Map: candidates from this check', href: '#/incident-map/candidates' }] : [],
        parts: r.source_table === 'algo_runs' ? [{ name: 'sample-register-a (demo)', status: 'ok', error: null, figures: { rows: 8800, new: 37 } }, { name: 'sample-register-b (demo)', status: 'failed', error: 'Sample: HTTP 503', figures: {} }] : [] });
    }
    return bad(404, 'not_found');
  }
  if (seg[1] === 'dead-letter') return ok({ items: dead.filter((d) => visible().some((j) => j.name === d.type)), by_class: dead.length ? [{ class: 'http_4xx', n: dead.length }] : [], can_control: admin });
  if (seg[1] === 'queue') {
    if (!admin) return denied();
    const i = dead.findIndex((d) => String(d.id) === seg[2]);
    if (i < 0) return bad(404, 'not_found');
    if (seg[3] === 'discard' && (body?.note ?? '').trim().length < 3) return bad(400, 'invalid', { message: 'Say in a few words why the job is discarded.' });
    log(seg[3] === 'retry' ? 'retried a job from the dead letter' : 'discarded a job from the dead letter', `${dead[i].type} #${dead[i].id}`);
    dead.splice(i, 1);
    return ok({ ok: true });
  }
  if (seg[1] === 'concurrency') {
    if (method === 'GET') return ok({ items: limits, default_limit: 1, note: 'Jobs that name a source or host run at most this many at a time; jobs of other sources are not held up. Keys without a limit run one job at a time.', can_control: admin });
    if (!admin) return denied();
    const k = limits.find((x) => x.key === body?.key);
    if (body?.max_running == null) { if (k) limits.splice(limits.indexOf(k), 1); }
    else if (k) k.max_running = body.max_running; else limits.push({ key: body.key, max_running: body.max_running, configured: true, note: null, running: 0, queued: 0, dead: 0, updated_by: me.name, updated_at: new Date().toISOString() });
    return ok({ ok: true });
  }
  return bad(404, 'not_found');
}
