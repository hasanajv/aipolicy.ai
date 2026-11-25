// Demo backend for the shared record layer: the Verification and Record history panels on record screens, the Review
// list and Sources & datasets → Data quality. SAMPLE DATA ONLY: every task, count, value and version below is an invented
// sample for the demo build (titles end in "(demo)"), nothing is fetched, saved or sent. Real data come from
// /admin/api/intel/record-info, /incidents/record-info, /review and /datasets/quality.
const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();

const DIM = [
  ['source_accessibility', 'Source accessibility', 'retrieved', 'Retrieved', 'source checks of the verification engine (best result among the record\'s checks)'],
  ['source_authority', 'Source authority', 'tier1_official_primary', 'Tier 1 · official primary', 'best authority tier among the retrieved sources of the verification engine'],
  ['retrieval', 'Retrieval', 'retrieved_and_read', 'Retrieved and read', 'retrievals recorded by the verification engine'],
  ['claim_support', 'Claim-to-source support', 'partly_supported', 'Partly supported', 'verification outcome "partially_verified"'],
  ['completeness', 'Completeness', 'missing_optional', 'Optional fields missing', 'required and optional fields of the dataset (shared validation library)'],
  ['classification_confidence', 'Classification confidence', 'ai_suggested', 'AI-suggested', 'classified by AI-assisted research (analysis_origin / origin), not individually confirmed'],
  ['human_review', 'Human review', 'bulk_published_no_individual_review', 'Bulk-published, not individually reviewed', 'published from a research snapshot in bulk ("Snapshot … publication"): not individually reviewed'],
  ['current_status', 'Current-status verification', 'not_confirmed', 'Checked, current status not confirmed', 'checked; the status was not confirmed (outcome "partially_verified")'],
];
const STATES = { draft: 'Draft', in_review: 'In review', published: 'Published', unpublished: 'Unpublished', withdrawn: 'Withdrawn', archived: 'Archived' };

function recordInfo(type, id) {
  const published = !/^IM-/.test(id) || id.endsWith('1');
  return {
    subject_type: type, id,
    verification: published ? { dimensions: DIM.map(([dimension, label, value, value_label, basis]) => ({ dimension, label, value, value_label, basis, detail: dimension === 'completeness' ? { missing_required: [], missing_optional: ['original_title'] } : {}, native: {}, method: 'program', assessed_at: ago(5) })), superseded_values: 0, note: null }
      : { dimensions: [], superseded_values: 0, note: 'Verification dimensions are derived for published records only (or the nightly derivation has not run since the record was published).' },
    history: {
      current: { native_state: published ? 'published' : 'in_review', pub_state: published ? 'published' : 'in_review' }, states: STATES,
      versions: [
        { version: 2, deleted: false, pub_state: published ? 'published' : 'in_review', native_state: published ? 'published' : 'in_review', changed_by: 'Demo editor', reason: 'Corrected the summary (demo)', origin: 'intel.records', at: ago(20),
          changes: [{ field: 'summary', from: 'Sample summary (demo).', to: 'Sample summary, corrected (demo).' }] },
        { version: 1, deleted: false, pub_state: published ? 'published' : 'in_review', native_state: published ? 'published' : 'in_review', changed_by: 'backfill (M1.11)', reason: 'Version 1: the record as stored when versioning began (demo)', origin: 'backfill', at: ago(30), changes: [] },
      ],
      events: [],
    },
  };
}

const TASKS = [
  { queue: 'hub_proposal', dataset: 'law-and-standards', area: 'hub', kind: 'new_record', title: 'Sample AI transparency act (demo)', automation_class: 'B', priority: 2, risk: 'high', reasons: ['New legal instrument', 'Confidence low'], native_state: 'pending', link: '#/hub/verify', h: 240 },
  { queue: 'hub_proposal', dataset: 'law-and-standards', area: 'hub', kind: 'update', title: 'Sample national AI strategy (demo)', automation_class: 'B', priority: 5, risk: 'normal', reasons: ['Confidence medium'], native_state: 'pending', link: '#/hub/verify', h: 50 },
  { queue: 'incident_case', dataset: 'incident-map', area: 'reports', kind: 'held', title: 'Sample benefits scoring case (demo)', automation_class: 'C', priority: 2, risk: 'high', reasons: ['Held for editorial decision'], native_state: 'in_review (held)', link: '#/incident-map/cases', h: 90 },
  { queue: 'incident_candidate', dataset: 'incident-map', area: 'reports', kind: 'candidate', title: 'Sample news report of a possible incident (demo)', automation_class: 'B', priority: 7, risk: 'normal', reasons: ['algorithm', 'welfare'], native_state: 'new', link: '#/incident-map/candidates', h: 10 },
  { queue: 'entity_duplicate', dataset: 'entities', area: 'sources', kind: 'duplicate', title: 'Sample software vendor (demo) / Sample software vendor B.V. (demo)', automation_class: 'B', priority: 6, risk: 'normal', reasons: ['loose_name'], native_state: 'open', link: '#/entity-review', h: 30 },
  { queue: 'registry_reports', dataset: 'bias-registry', area: 'reports', kind: 'triage', title: 'Bias Registry reports awaiting triage', item_count: 3, automation_class: 'C', priority: 2, risk: 'high', reasons: [], native_state: 'received/screening/triage', link: '#/reports', h: null },
  { queue: 'advisory_approval', dataset: 'advisory', area: 'advisory', kind: 'approval', title: 'Engagement awaiting approval (Bias audit)', automation_class: 'C', priority: 3, risk: 'normal', reasons: ['Proposal approval by an administrator'], native_state: 'approval', link: '#/engagements', h: 70 },
  { queue: 'lab_approval', dataset: 'research-lab', area: 'experiments', kind: 'approval', title: 'Sample study (demo)', automation_class: 'C', priority: 3, risk: 'normal', reasons: ['Second-person approval of the pre-registered plan'], native_state: 'review', link: '#/experiments', h: 26 },
  { queue: 'news_draft', dataset: 'news', area: 'news', kind: 'editorial_review', title: 'Sample news draft (demo)', automation_class: 'B', priority: 5, risk: 'normal', reasons: [], native_state: 'awaiting_verification', link: '#/aipolicy-news/articles', h: 3 },
  { queue: 'weekly_edition', dataset: 'weekly', area: 'newsletter', kind: 'approval', title: 'aipolicy Monthly no. 7 (en) (demo)', automation_class: 'B', priority: 3, risk: 'normal', reasons: ['Approval of one exact version'], native_state: 'awaiting_approval', link: '#/newsletter', h: 14 },
].map((t, i) => ({ id: i + 1, item_count: 1, state: 'open', assignee: null, ws_assignee_name: null, deferred_until: null, defer_reason: null, subject_type: null, subject_id: null, authority: null, verification: null, ...t, opened_at: t.h == null ? null : ago(t.h), age: t.h == null ? 'unknown' : t.h < 24 ? 'today' : t.h < 168 ? 'this week' : 'this month' }));
const DATASETS = { 'law-and-standards': 'Law & Standards', 'incident-map': 'Incident Map', entities: 'Entities', 'bias-registry': 'Bias Registry', advisory: 'Advisory', 'research-lab': 'Research Lab', news: 'AI Policy News', weekly: 'aipolicy Monthly' };
const CLASSES = { A: 'A · fully automatable', B: 'B · AI-assisted, human-approved', C: 'C · human decision' };
const KINDS = { new_record: 'New record', update: 'Update', editorial_review: 'Editorial review', held: 'Held for decision', candidate: 'Candidate', duplicate: 'Possible duplicate', source_trust: 'Source to trust or dismiss', triage: 'Triage', approval: 'Approval', independence: 'Independence review' };

// M6.2 workspace (demo): the same decision labels as the API's table (modules/review/workspace.ts); nothing is saved.
const SLA = { urgent: 3, normal: 14, low: 60 };
const ACTIONS = {
  hub_proposal: [{ decision: 'approve', label: 'Approve and publish', effect: 'Verifies the proposal and publishes the record through the Verify screen\'s own step (demo: nothing is saved).', bulk: false },
    { decision: 'reject', label: 'Reject', effect: 'Rejects the proposal; the record is not changed.', bulk: false },
    { decision: 'request_changes', label: 'Send back for research', effect: 'Marks the proposal "needs research" with the reason.', bulk: false }],
  incident_candidate: [{ decision: 'reject', label: 'Dismiss', effect: 'Dismisses the intake candidate (it can be restored). No case is created or changed.', bulk: true }],
};
const slaDays = (p) => (p <= 2 ? SLA.urgent : p <= 5 ? SLA.normal : SLA.low);
const DECISIONS = [];
function withWorkspace(t, canEdit) {
  const due = t.opened_at ? new Date(new Date(t.opened_at).getTime() + slaDays(t.priority) * 864e5).toISOString() : null;
  const deferred = !!t.deferred_until && new Date(t.deferred_until) > new Date();
  return { ...t, sla_due_at: due, deferred, overdue: t.state !== 'resolved' && !deferred && !!due && new Date(due) < new Date(),
    actions: canEdit && t.state !== 'resolved' ? (ACTIONS[t.queue] ?? []).map((a) => ({ ...a, bulk: a.bulk && t.risk !== 'high' })) : [] };
}

function review(q, can, canEdit, me) {
  const mine = TASKS.filter((t) => can(t.area) && t.state !== 'resolved').map((t) => withWorkspace(t, canEdit))
    .filter((t) => !q.workspace || (q.workspace === 'mine' ? t.ws_assignee_name === me?.name : q.workspace === 'unassigned' ? !t.ws_assignee_name && !t.assignee : q.workspace === 'overdue' ? t.overdue : t.deferred));
  let items = mine.filter((t) => (!q.dataset || t.dataset === q.dataset) && (!q.class || t.automation_class === q.class) && (!q.risk || t.risk === q.risk) && (!q.queue || t.queue === q.queue)
    && (!q.age || t.age === q.age) && (!q.q || t.title.toLowerCase().includes(q.q.toLowerCase())));
  const group = q.group || 'dataset';
  const key = (t) => ({ dataset: t.dataset, queue: t.queue, priority: String(t.priority), risk: t.risk, class: t.automation_class, age: t.age, reviewer: t.assignee ?? 'unassigned', authority: 'not derived', verification: 'not derived' })[group];
  const groups = Object.values(items.reduce((o, t) => { const k = key(t); (o[k] ??= { key: k, tasks: 0, items: 0, top_priority: 9 }); o[k].tasks++; o[k].items += t.item_count; o[k].top_priority = Math.min(o[k].top_priority, t.priority); return o; }, {}));
  items = [...items].sort((a, b) => a.priority - b.priority);
  const queues = [...new Set(mine.map((t) => t.queue))].map((id) => ({ id, label: id.replace(/_/g, ' '), dataset: mine.find((t) => t.queue === id).dataset }));
  return { group, groups, total: items.length, page: 1, pageSize: 50, items, last_sync: ago(0.1), sla: SLA,
    workspace: { can_act: canEdit, batch_limit: 25, sla: SLA, rule: 'Demo: decisions, assignments and deferrals change only this page in your browser; nothing is saved or sent. In the real panel each dataset\'s own route carries the decision out.' },
    options: { queues, datasets: [...new Set(mine.map((t) => t.dataset))].map((id) => ({ id, label: DATASETS[id] })), groups: Object.keys({ dataset: 1, queue: 1, priority: 1, risk: 1, class: 1, age: 1, reviewer: 1, authority: 1, verification: 1 }), classes: CLASSES, kinds: KINDS, datasetLabels: DATASETS },
    counts: [...new Set(mine.map((t) => t.dataset))].map((d) => ({ dataset: d, tasks: mine.filter((t) => t.dataset === d).length, items: mine.filter((t) => t.dataset === d).reduce((a, t) => a + t.item_count, 0), high: mine.filter((t) => t.dataset === d && t.risk === 'high').length })) };
}

const QUALITY = [
  { subject_type: 'intel_records', label: 'Law & Standards record', dataset: 'law-and-standards', records: 40, by_pub_state: { published: 38, in_review: 2 }, missing_required_by_field: { status: 1 }, invalid_by_field: {}, without_sources: 0, outdated: 2, never_checked: 1,
    missing_optional_by_field: { official_url: 12, original_title: 9 }, not_published: 2, ready_for_publication: 1, stale_after_days: 365, last_checked: 'the latest verification decision (verification_at)' },
  { subject_type: 'intel_institutions', label: 'Law & Standards institution', dataset: 'law-and-standards', records: 12, by_pub_state: { published: 12 }, missing_required_by_field: {}, invalid_by_field: {}, without_sources: 0, outdated: 0, never_checked: 0,
    missing_optional_by_field: { website: 12, mandate: 12 }, not_published: 0, ready_for_publication: 0, stale_after_days: 365, last_checked: 'the latest verification decision (verification_at)' },
  { subject_type: 'im_cases', label: 'Incident Map case', dataset: 'incident-map', records: 15, by_pub_state: { published: 14, in_review: 1 }, missing_required_by_field: {}, invalid_by_field: { sector: 1 }, without_sources: 0, outdated: 1, never_checked: 13,
    missing_optional_by_field: { developer: 6, place: 4 }, not_published: 1, ready_for_publication: 1, stale_after_days: 183, last_checked: 'the latest link check of the case sources (im_sources.last_checked); the monthly status-review flag also counts' },
  { subject_type: 'algo_systems', label: 'Algorithm Register entry', dataset: 'algorithm-register', records: 120, by_pub_state: { published: 120 }, missing_required_by_field: {}, invalid_by_field: {}, without_sources: 0, outdated: 0, never_checked: 0,
    missing_optional_by_field: { developer: 70, start_date: 60 }, not_published: 0, ready_for_publication: 0, stale_after_days: 62, last_checked: 'the latest retrieval of the source dataset (retrieved_at; monthly refresh)' },
];
const AREA_OF = { intel_records: 'hub', intel_institutions: 'hub', algo_systems: 'hub', im_cases: 'reports' };
const ISSUES = [
  { id: 1, dataset: 'law-and-standards', subject_type: 'intel_records', subject_id: '00000000-0000-4000-8000-00000000d001', title: 'Sample act without a status (demo)', pub_state: 'published', check_id: 'missing_required', field: 'status', detail: 'status is empty', severity: 'error' },
  { id: 2, dataset: 'incident-map', subject_type: 'im_cases', subject_id: 'IM-D0D0D1', title: 'Sample case with an unknown sector (demo)', pub_state: 'published', check_id: 'unknown_value', field: 'sector', detail: 'sector: "sample" is not in the vocabulary', severity: 'error' },
  { id: 3, dataset: 'law-and-standards', subject_type: 'intel_records', subject_id: '00000000-0000-4000-8000-00000000d002', title: 'Sample strategy checked long ago (demo)', pub_state: 'published', check_id: 'outdated', field: null, detail: 'last checked more than 365 days ago (the latest verification decision)', severity: 'warning' },
  { id: 4, dataset: 'law-and-standards', subject_type: 'ds_datasets', subject_id: 'law-and-standards', title: 'Law & Standards', pub_state: null, check_id: 'no_licence', field: 'licence', detail: 'the dataset has no licence recorded (owner decision pending)', severity: 'warning' },
];

export function recordsDemo({ method, seg, q, body, me, team = [], canEdit = false, can, ok, bad, log }) {
  if ((seg[0] === 'intel' || seg[0] === 'incidents') && seg[1] === 'record-info') {
    if (!can(seg[0] === 'intel' ? 'hub' : 'reports')) return bad(403, 'not_allowed');
    const type = seg[2], id = decodeURIComponent(seg[3] ?? '');
    if (!type || !id) return bad(404, 'not_found');
    if (seg[4] === 'versions') return ok({ version: Number(seg[5]), snapshot: { id, summary: 'Sample summary (demo).' }, pub_state: 'published', changed_by: 'backfill (M1.11)', reason: null, at: ago(30) });
    return ok(recordInfo(type, id));
  }
  if (seg[0] === 'review') {
    if (seg[1] === 'sync' && method === 'POST') { log('mirrored the review queues into the review list'); return ok({ ok: true, open: TASKS.filter((t) => can(t.area)).length, queues: 12 }); }
    if (seg[1] === 'staff') return ok({ items: team.filter((p) => p.active && p.role !== 'reviewer').map((p) => ({ id: p.id, name: p.name, areas: [...new Set(TASKS.map((t) => t.area))] })) });
    if (seg[1] === 'tasks' && seg[3] === 'history') return ok({ task: { id: Number(seg[2]) }, items: DECISIONS.filter((d) => d.task_id === Number(seg[2])) });
    if (method === 'POST' && ['decide', 'assign', 'defer'].includes(seg[1])) {
      if (!canEdit) return bad(403, 'not_allowed');
      const tasks = TASKS.filter((t) => (body?.ids ?? []).includes(t.id) && can(t.area));
      if (!tasks.length) return bad(404, 'not_found');
      const at = new Date().toISOString();
      if (seg[1] === 'decide') {
        if ((body?.reason ?? '').trim().length < 3) return bad(400, 'invalid');
        if (tasks.some((t) => !(ACTIONS[t.queue] ?? []).some((a) => a.decision === body.decision))) return bad(409, 'not_available', { message: 'Open the task to decide it in its own screen.' });
        for (const t of tasks) { t.state = 'resolved'; DECISIONS.unshift({ task_id: t.id, decision: body.decision, reason: body.reason, actor_name: me?.name, outcome: 'done', at }); }
        log(`decided review tasks from the review workspace: ${body.decision} (demo)`);
        return ok({ ok: true, done: tasks.length, results: tasks.map((t) => ({ id: t.id, ok: true, status: 200 })), synced: true });
      }
      if (seg[1] === 'assign') {
        const p = team.find((x) => x.id === body?.staff_id) ?? null;
        for (const t of tasks) { t.ws_assignee_name = p?.name ?? null; DECISIONS.unshift({ task_id: t.id, decision: p ? 'assign' : 'unassign', reason: null, actor_name: me?.name, outcome: 'done', at }); }
        log(p ? 'assigned review tasks (demo)' : 'removed the assignment of review tasks (demo)');
        return ok({ ok: true, changed: tasks.length, to: p?.name ?? null });
      }
      if (body?.until && (body?.reason ?? '').trim().length < 3) return bad(400, 'reason_required', { message: 'Write why the task waits.' });
      for (const t of tasks) { t.deferred_until = body?.until ? `${body.until}T23:59:59Z` : null; t.defer_reason = body?.until ? body.reason : null; }
      log(body?.until ? 'deferred review tasks (demo)' : 'ended the deferral of review tasks (demo)');
      return ok({ ok: true, changed: tasks.length, until: body?.until ?? null });
    }
    return ok(review(q, can, canEdit, me));
  }
  if (seg[0] === 'datasets' && seg[1] === 'quality') {
    if (!can('datasets')) return bad(403, 'not_allowed');
    const types = Object.keys(AREA_OF).filter((t) => can(AREA_OF[t]));
    if (seg[2] === 'run' && method === 'POST') { log('ran the data quality report'); return ok({ ok: true, run_id: 2 }); }
    if (seg[2] === 'derive' && method === 'POST') { log('recomputed the verification dimensions and record versions'); return ok({ ok: true }); }
    const visible = QUALITY.filter((d) => types.includes(d.subject_type));
    if (seg[2] === 'issues') {
      const ds = new Set(visible.map((d) => d.dataset));
      const items = ISSUES.filter((i) => ds.has(i.dataset) && (!q.dataset || i.dataset === q.dataset) && (!q.check || i.check_id === q.check) && (!q.severity || i.severity === q.severity));
      return ok({ items, total: items.length, page: 1, pageSize: 50 });
    }
    return ok({ run: { id: 1, started_at: ago(6), finished_at: ago(6), run_by: 'quality-report (demo)', duration_ms: 1200 }, datasets: visible,
      licences: { datasets_without_licence: [...new Set(visible.map((d) => d.dataset))], register_sources_without_licence: null }, dimensions: DIM.map(([id, label]) => ({ id, label })), values: {}, pub_states: STATES });
  }
  return null;
}
