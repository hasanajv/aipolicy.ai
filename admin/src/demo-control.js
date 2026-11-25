// Demo backend for the admin control centre: Home's action queue (M6.1) and System health (M6.8). SAMPLE DATA ONLY:
// every entry, count and time below is invented for the demo build and marked "(demo)" or "Sample"; nothing is fetched,
// saved or sent. Real data come from /admin/api/dashboard/actions and /admin/api/system-health.
const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();

const ACTIONS = [
  { id: 'audit:not_verified', area: 'activity', category: 'security', category_label: 'Security', priority: 3, title: 'The activity-log chain has not been verified recently (demo)', detail: 'Sample alert: last verified more than 48 hours ago.', count: null, link: '#/activity', since: null },
  { id: 'review:hub_proposal', area: 'hub', category: 'review', category_label: 'Review', priority: 1, title: 'Law & Standards proposals (Verify)', detail: '1 high risk · 1 past the review time (demo)', count: 2, link: '#/review?queue=hub_proposal', since: ago(240) },
  { id: 'review:incident_case', area: 'reports', category: 'review', category_label: 'Review', priority: 2, title: 'Incident Map cases in review', detail: '1 high risk (demo)', count: 1, link: '#/review?queue=incident_case', since: ago(90) },
  { id: 'messages:reporters', area: 'reports', category: 'messages', category_label: 'Messages', priority: 2, title: 'Reporters waiting for a reply', detail: 'Sample count (demo)', count: 2, link: '#/inbox', since: null },
  { id: 'job:worker:sources-sync', area: 'jobs', category: 'jobs', category_label: 'Failed jobs', priority: 2, title: 'Source registry: keep the central list of sources in step', detail: 'The last run failed (sample)', count: null, link: '#/jobs/worker/sources-sync', since: null },
  { id: 'review:weekly_edition', area: 'newsletter', category: 'review', category_label: 'Review', priority: 3, title: 'aipolicy Monthly editions awaiting approval', detail: null, count: 1, link: '#/review?queue=weekly_edition', since: ago(14) },
  { id: 'sources:failing', area: 'sources', category: 'sources', category_label: 'Failing sources', priority: 4, title: '2 sources failing (demo)', detail: 'Sample regulator feed (demo), Sample open-data portal (demo)', count: 2, link: '#/sources?health=failing', since: null },
  { id: 'expiring:engagements', area: 'advisory', category: 'expiring', category_label: 'Due soon', priority: 4, title: 'Advisory engagements due in the next 14 days or overdue', detail: 'Sample count (demo)', count: 1, link: '#/engagements', since: null },
  { id: 'review:news_draft', area: 'news', category: 'review', category_label: 'Review', priority: 5, title: 'AI Policy News drafts awaiting the editor', detail: null, count: 1, link: '#/review?queue=news_draft', since: ago(3) },
  { id: 'enquiries:open', area: 'enquiries', category: 'enquiries', category_label: 'Enquiries', priority: 5, title: 'Messages from the contact form', detail: 'Sample count (demo)', count: 3, link: '#/enquiries', since: ago(50) },
  { id: 'review:incident_candidate', area: 'reports', category: 'review', category_label: 'Review', priority: 7, title: 'Incident Map intake candidates', detail: null, count: 1, link: '#/review?queue=incident_candidate', since: ago(10) },
];

function health() {
  const jobs = [['worker', 'news', 'AI Policy News: crawl, assess, select and write', 'succeeded', 0.1], ['worker', 'review-sync', 'Review tasks: mirror every review queue into the unified review list', 'succeeded', 0.1],
    ['worker', 'sources-sync', 'Source registry: keep the central list of sources in step', 'failed', 1], ['worker', 'audit-anchor', 'Activity log: verify the chain and anchor its latest hash', 'succeeded', 60],
    ['worker', 'system-health', 'System health: run the health checks, open and close alerts, e-mail new alerts as configured', 'succeeded', 0.2]]
    .map(([kind, name, label, st, h]) => ({ kind, name, label: `${label} (demo)`, last_status: st, last_run_at: ago(h), last_success_at: st === 'succeeded' ? ago(h) : ago(25), last_error: st === 'failed' ? 'Sample error: connection refused' : null, failed_7d: st === 'failed' ? 1 : 0 }));
  return {
    checked_at: new Date().toISOString(), overall: 'warning', can_check: true,
    checks: [{ key: 'job:worker:sources-sync', category: 'jobs', severity: 'warning', title: 'Job failed: Source registry: keep the central list of sources in step (demo)', detail: 'Sample error: connection refused', link: '#/jobs' },
      { key: 'audit:not_verified', category: 'security', severity: 'warning', title: 'The activity-log chain has not been verified recently (demo)', detail: 'Sample alert.', link: '#/activity' }],
    database: { ok: true, latency_ms: 2, version: 'sample (demo)', size_bytes: 52_000_000 },
    worker: { status: 'running', last_tick_at: ago(0.01), last_finish_at: ago(0.01), age_s: 40, stale_after_minutes: 5, running_now: [{ job: 'news', until: ago(-0.1) }] },
    queue: { queued: 4, ready: 1, running: 1, paused: 0, expired_leases: 0, dead_letter: 1, oldest_ready_at: ago(0.05), lag_s: 180, lag_warn_minutes: 30,
      by_queue: [{ queue: 'collect', queued: 3, ready: 1, running: 1, lag_s: 180, dead_letter: 1 }, { queue: 'process', queued: 1, ready: 0, running: 0, lag_s: null, dead_letter: 0 }] },
    jobs,
    storage: { database_bytes: 52_000_000, raw_files: 120, raw_bytes: 34_000_000, root_configured: false, folders: [{ dir: 'raw', files: 120, bytes: 34_000_000, complete: true }, { dir: 'text', files: 98, bytes: 6_000_000, complete: true }], folders_bytes: 40_000_000, folders_complete: true },
    network: { share: 0.3, min_hosts: 3, rule: 'A run that cannot reach more than 30 % of at least 3 distinct hosts is treated as a network outage: it writes nothing about links and keeps the previous statuses.',
      runs: [{ table: 'algo_runs', label: 'Algorithm Register refresh', last_run_at: ago(400), last_status: 'succeeded', tripped_last_run: false, trips_30d: 0 },
        { table: 'im_runs', label: 'Incident Map check (links)', last_run_at: ago(400), last_status: 'succeeded', tripped_last_run: false, trips_30d: 0 },
        { table: 'intel_verification_runs', label: 'Law & Standards verification', last_run_at: ago(30), last_status: 'succeeded', tripped_last_run: false, trips_30d: 0 }] },
    audit: { verified: true, ok: true, entries: 1200, checked_at: ago(60), by: 'audit-anchor job', age_h: 60, first_break: null, max_age_h: 48 },
    ai: { paused: true, spent_today_usd: 0, spent_month_usd: 0, note: 'AI is paused (owner decision): nothing calls an AI provider; every public feature works without it.' },
    email: { configured: false, note: 'Demo: no e-mail service is configured; mail is logged, not sent.' },
    backups: { status: 'not_known', note: 'Backups are made outside the application and are not recorded in the database, so this panel cannot tell whether the last one succeeded (demo).' },
    review_sync: { at: ago(0.1) }, search_index: { documents: 1000, last_indexed_at: ago(20) },
    open_alerts: [{ key: 'job:worker:sources-sync' }, { key: 'audit:not_verified' }], last_alert_check_at: ago(0.2),
  };
}

export function controlDemo({ method, p, can, ok, bad, log }) {
  if (p === '/dashboard/actions') {
    const items = ACTIONS.filter((a) => can(a.area));
    return ok({ items, generated_at: new Date().toISOString(), review_last_sync: ago(0.1), due_soon_days: 14 });
  }
  if (p === '/system-health' || p === '/system-health/check') {
    if (!can('health')) return bad(403, 'not_allowed');
    if (method === 'POST') { log('ran the system health checks (demo)'); return ok({ ok: true, checks: 2, opened: 0, closed: 0, open: 2, emails_sent: 0 }); }
    return ok(health());
  }
  return null;
}
