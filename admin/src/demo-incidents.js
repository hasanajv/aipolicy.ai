// Demo backend for the Incident Map screens. The sample cases are REAL decided cases, taken as collected from the
// researchers' snapshot when it is built (api/data/incident-map/snapshot-2026-11/demo-cases.json: decided cases with
// an official document). No case, organisation or person is invented here. What IS sample data: the editorial states,
// who did what and when, the monthly run, the link results and the candidates (all labelled "Sample").
//
// The fourth status group, "Not upheld": the snapshot build adds two such cases to demo-cases.json once the research
// files carry the new statuses. Until then the two examples come from demo-incidents-not-upheld.json: the researchers'
// own rows for the New York DFS inquiry into the Apple Card (no violation found) and Walters v. OpenAI (claim
// rejected), every fact and source as collected on 17 November 2026, with only the legal status set to
// "claim_rejected_or_no_violation_found" (the rows said "regulator decision" and "final court ruling").
import SNAPSHOT_CASES from '../../api/data/incident-map/snapshot-2026-11/demo-cases.json';
import NOT_UPHELD from './demo-incidents-not-upheld.json';
import META from '../../api/data/incident-map/snapshot-2026-11/demo-meta.json';

const ago = (h) => new Date(Date.now() - h * 3_600_000).toISOString();
const words = (s) => (s ?? '').trim().split(/\s+/).filter(Boolean).length;
const label = (name, code) => META.enums[name].find((x) => x.code === code)?.label ?? code ?? null;
const groupOf = (status) => META.status_groups.find((g) => g.statuses.includes(status))?.code ?? null;
const cname = (code) => META.country_names[code] ?? code;
const TEAM = 'Research team (demo)';
const notUpheld = (c) => groupOf(c.legal_status) === 'not_upheld';
const positionRequired = (group) => group !== 'established' && group !== 'not_upheld';
const CASES = SNAPSHOT_CASES.some(notUpheld) ? SNAPSHOT_CASES : [...SNAPSHOT_CASES, ...NOT_UPHELD.filter((n) => !SNAPSHOT_CASES.some((c) => c.key === n.key))];
for (const c of CASES) if (!META.country_names[c.country]) META.country_names[c.country] = c.country;
// Editorial states of the sample: most are published, some wait for review.
const STATES = ['published', 'published', 'published', 'published', 'published', 'in_review', 'published', 'in_review', 'in_review', 'in_review'];
// Of the cases that were not upheld, the first is published in the sample and the others wait for review.
const firstNotUpheld = CASES.findIndex(notUpheld);
const days = (i) => Math.max(1, 8 - i);   // how long ago the sample says a case was handled (never in the future)
let hid = 0;
const hist = (actor, action, at, note = null, fields = []) => ({ id: ++hid, at, actor, action, note, fields });

const cases = CASES.map((c, i) => {
  const state = notUpheld(c) ? (i === firstNotUpheld ? 'published' : 'in_review') : STATES[i] ?? 'in_review', pub = state === 'published';
  const history = [hist('import', 'imported', ago(24 * 9), `From snapshot 2026-11 (collector: ${c.collector}). State: in review.`)];
  if (pub) history.unshift(hist('Valon Hasanaj', 'published', ago(24 * days(i) + 3), null, [{ field: 'state', label: 'State', from: 'in_review', to: 'published' }]));
  return { ...c, state, state_reason: null, hold_reason: null, editor_notes: null, status_source_url: c.sources[0]?.url ?? null, edited_fields: [], edited_at: null, edited_by: null, import_snapshot: '2026-11', imported_at: ago(24 * 9),
    import_pending: null, status_review_due: false, dead_primary_source: false, created_by: 'import', created_at: ago(24 * 9), updated_at: ago(24 * days(i)), published_at: pub ? ago(24 * days(i) + 3) : null, published_by: pub ? 'Valon Hasanaj' : null,
    first_published_at: pub ? ago(24 * days(i) + 3) : null, public_updated_at: pub ? ago(24 * days(i) + 3) : null,
    sources: c.sources.map((s, k) => ({ id: i * 100 + k, position: k, ...s, last_checked: pub ? ago(24 * 2) : null, ok: pub ? true : null, check_note: null })),
    timeline: c.timeline.map((t, k) => ({ id: i * 100 + k, position: k, date: t.date, event: t.event, source_index: t.source })),
    corrections: [], changes: pub ? [{ id: i + 1, change: 'added', date: ago(24 * days(i) + 3), note: null, created_by: 'Valon Hasanaj' }] : [], history };
});
// Sample link result on one published case (the monthly check's finding is sample data, not a statement about the page).
const flagged = cases.find((c) => c.state === 'published' && c.sources.length > 2);
if (flagged) { const s = flagged.sources.at(-1); s.ok = false; s.http_status = 404; s.check_note = 'Sample: HTTP 404 in the demo'; flagged.history.unshift(hist('monthly check', 'flag', ago(24 * 2), 'Sample: one source link did not open at the monthly check.')); }

// Sample periodic-review fields (M2.1): next review from the status group's interval; one sample case is overdue.
const REVIEW_MONTHS = { alleged_or_pending: 6, established: 12, reported: 12, not_upheld: 24 };
const reviewDue = (c, months = settings.reviewMonths) => { const base = new Date(c.last_reviewed_at ?? c.first_published_at ?? c.created_at); base.setUTCMonth(base.getUTCMonth() + (months[groupOf(c.legal_status)] ?? months.reported)); return base.toISOString(); };
const refreshReview = () => { for (const c of cases) { c.next_review_at = reviewDue(c); c.review_overdue = c.state === 'published' && c.next_review_at < new Date().toISOString(); c.last_checked_at = c.sources.map((s) => s.last_checked).filter(Boolean).sort().at(-1) ?? null; } };
for (const c of cases) Object.assign(c, { reviewer: null, last_reviewed_at: null, last_reviewed_by: null });
const overdueSample = cases.find((c) => c.state === 'published');
if (overdueSample) { overdueSample.last_reviewed_at = ago(24 * 400); overdueSample.last_reviewed_by = 'Valon Hasanaj'; }
let candidates = [
  ['Sample: regulator fines a company over automated credit decisions', 'Sample regulator (press feed)', ['automated decision', 'scoring'], 30],
  ['Sample: court press release on the use of facial recognition by a police force', 'Sample court (press feed)', ['facial recognition'], 52],
  ['Sample: data protection authority opens an investigation into a hiring algorithm', 'Sample authority (news feed)', ['algorithm'], 75],
  ['Sample: annual report mentions artificial intelligence', 'Sample authority (news feed)', ['artificial intelligence'], 110],
  ['Sample: guidance on profiling published', 'Sample regulator (press feed)', ['profiling'], 160],
].map(([title, publisher, kw, h], i) => ({ id: i + 1, title, url: `https://example.org/sample-press/${i + 1}`, summary: 'Sample text. In the real panel this is the feed item’s own summary.', publisher, feed_id: 'sample-feed', feed_name: 'Sample feed', country: null,
  matched_keywords: kw, published_at: ago(h), fetched_at: ago(24 * 2), state: 'new', promoted_case_id: null, decided_by: null, decided_at: null, origin: 'feed', document_id: null,
  possible_duplicates: i === 2 && cases[0] ? [{ kind: 'title', case_id: cases[0].id, detail: 'Sample: similar title to an existing case' }] : [], submitted_by: null, note: null }));
let feeds = META.feeds.map((f, i) => ({ ...f, disabled_reason: f.disabled_reason ?? null, position: i, last_fetched_at: f.enabled ? ago(24 * 2) : null, last_status: f.enabled ? 'ok' : null, last_error: null, last_items: f.enabled ? 10 + i * 3 : null,
  last_matches: f.enabled ? i % 3 : null, candidates: 0, waiting: 0, created_at: ago(24 * 9) }));
let settings = { keywords: [...META.keywords], statusReviewMonths: 6, reviewMonths: { ...REVIEW_MONTHS }, duplicateWindowDays: 180 };
refreshReview();
const feedRows = () => feeds.filter((f) => f.enabled).map((f) => ({ feed_id: f.id, name: f.name, status: 'ok', items: f.last_items ?? 0, matched: f.last_matches ?? 0, new_candidates: 0, already_known: f.last_matches ?? 0 }));
let runs = [{ id: 1, period: new Date().toISOString().slice(0, 7), trigger: 'scheduled', status: 'completed', requested_by: 'scheduler', requested_at: ago(24 * 2 + 0.2), started_at: ago(24 * 2 + 0.1), finished_at: ago(24 * 2),
  stats: { feeds: 15, feeds_ok: 15, feeds_failed: 0, items_read: 1383, items_matched: 16, candidates_new: 5, candidates_waiting: 5, links_checked: 24, links_ok: 22, links_broken: 1, links_unknown: 1, cases_dead_primary_source: 0, status_review_due: 0,
    published_cases: 6, files: 3, ai: 'not used' }, error: null, feeds: feedRows(), log: [{ at: ago(24 * 2), level: 'info', message: 'Sample: links: 24 addresses of published cases checked; 22 open, 1 does not open, 1 could not be judged' },
    { at: ago(24 * 2), level: 'info', message: 'Sample: snapshot: 6 published cases stored as Excel and JSON' }] }];

const reachable = (s) => s.ok === true || (s.ok == null && s.http_status >= 200 && s.http_status < 400);
function checklist(c) {
  const req = META.required.filter((f) => (f === 'harm_types' ? !(c.harm_types ?? []).length : c[f] == null || String(c[f]).trim() === ''));
  const group = groupOf(c.legal_status), n = words(c.summary), okSrc = c.sources.filter(reachable).length;
  const items = [
    { id: 'required', ok: !req.length, text: req.length ? `Required fields are empty: ${req.map((f) => META.fields[f] ?? f).join(', ')}` : 'Every required field is filled in' },
    { id: 'source', ok: okSrc > 0, text: !c.sources.length ? 'The case has no source' : okSrc ? `${okSrc} of ${c.sources.length} sources can be opened` : 'None of the sources is known to open', hint: 'A published case needs at least one source a reader can open.' },
    { id: 'status_source', ok: !!c.status_source_url && c.sources.some((s) => s.url === c.status_source_url), text: c.status_source_url && c.sources.some((s) => s.url === c.status_source_url) ? 'The legal status has a source' : 'The legal status has no source among the sources of the case',
      hint: 'Choose the source that establishes the legal status (normally the court or regulator document).' },
    { id: 'subject_position', ok: !positionRequired(group) || !!c.subject_position?.trim(), text: group === 'established' ? 'Decided or acknowledged: the organisation\'s position is not required' : group === 'not_upheld' ? 'Not upheld: the organisation\'s position is optional' : c.subject_position?.trim() ? 'The organisation\'s position is recorded' : 'The organisation\'s position is missing',
      hint: 'For a matter that is alleged, pending or reported, record what the organisation said, or "No public statement found in the sources consulted".' },
    { id: 'summary', ok: n >= 15 && n <= 125, text: n < 15 ? `The summary is very short (${n} words)` : n > 125 ? `The summary has ${n} words (about 110 at most)` : `The summary has ${n} words`, hint: 'About 110 words at most, neutral, in our own words.' },
    { id: 'title', ok: !!c.title && c.title.length <= 90, text: !c.title ? 'There is no title' : c.title.length > 90 ? `The title has ${c.title.length} characters (90 at most)` : 'The title fits' },
  ];
  if (c.hold_reason?.trim()) items.push({ id: 'hold', ok: false, text: `Held for editorial decision: ${c.hold_reason.trim()}`, hint: 'Decide the point, then clear the hold in the case (Internal).' });
  if (c.evidence_grade === 'C' && c.legal_status && c.legal_status !== 'reported_only') items.push({ id: 'grade', ok: true, warn: true, text: `Evidence grade C with the status "${label('legal_status', c.legal_status)}": the status is as press or NGO sources report it`,
    hint: 'Check that the sources really report this status. Where an official document can be found, add it and raise the grade.' });
  if (c.sanction_amount != null && group === 'not_upheld') items.push({ id: 'annulled_amount', ok: true, warn: true, text: 'The sanction amount of a matter that was not upheld is not shown as a sanction',
    hint: 'The public case shows the amount only where the outcome text mentions it: write the annulled amount into the outcome.' });
  if (c.review_note?.trim() && c.state !== 'published' && !c.first_published_at) items.push({ id: 'review_note', ok: false, text: `The collector asks for a check: ${c.review_note.trim().slice(0, 400)}`, hint: 'Check the point, then clear the note for the reviewer (or publish anyway if it is settled).' });
  return items;
}
const full = (c, admin) => { const list = checklist(c); return { ...c, country_name: cname(c.country), sources: c.sources.map((s) => ({ ...s, reachable: reachable(s) })), status_group: groupOf(c.legal_status), checklist: list, checklist_open: list.filter((x) => !x.ok).length,
  from_candidates: candidates.filter((k) => k.promoted_case_id === c.id), labels: { legal_status: label('legal_status', c.legal_status), status_group: META.status_groups.find((g) => g.code === groupOf(c.legal_status))?.label ?? null, sector: label('sector', c.sector) },
  can: { publish: true, publish_anyway: admin, save_anyway: admin, delete: admin && !c.first_published_at } }; };
const listItem = (c) => ({ id: c.id, key: c.key, title: c.title, country: c.country, country_name: cname(c.country), deployer: c.deployer, sector: c.sector, date_key: c.date_key, legal_status: c.legal_status, status_group: groupOf(c.legal_status), status_as_of: c.status_as_of,
  evidence_grade: c.evidence_grade, collector_confidence: c.collector_confidence, state: c.state, collector: c.collector, review_note: c.review_note ? c.review_note.slice(0, 240) : null, hold_reason: c.hold_reason, status_review_due: c.status_review_due,
  dead_primary_source: c.dead_primary_source, import_pending: !!c.import_pending, published_at: c.published_at, published_by: c.published_by, updated_at: c.updated_at, edited_at: c.edited_at, edited_by: c.edited_by, has_position: !!c.subject_position,
  sources: c.sources.length, broken_sources: c.sources.filter((s) => s.ok === false).length, labels: { legal_status: label('legal_status', c.legal_status), status_group: null, sector: label('sector', c.sector) } });
const attention = (c) => c.status_review_due || c.dead_primary_source || !!c.import_pending || c.sources.some((s) => s.ok === false);
const publicCase = (c) => ({ id: c.id, title: c.title, case_name: c.case_name, summary: c.summary, what_the_system_did: c.what_the_system_did, country: c.country, country_name: cname(c.country), place: c.place, date_start: c.date_start, date_key: c.date_key,
  sector: c.sector, system_name: c.system_name, deployer: c.deployer, developer: c.developer, people_affected: c.people_affected, legal_status: c.legal_status, status_group: groupOf(c.legal_status), status_as_of: c.status_as_of, outcome: c.outcome,
  sanction_amount: notUpheld(c) ? null : c.sanction_amount, sanction_currency: notUpheld(c) ? null : c.sanction_currency, subject_position: c.subject_position, subject_position_required: positionRequired(groupOf(c.legal_status)), evidence_grade: c.evidence_grade,
  labels: { sector: label('sector', c.sector), system_type: label('system_type', c.system_type), ai_involved: label('ai_involved', c.ai_involved), deployer_type: label('deployer_type', c.deployer_type), legal_status: label('legal_status', c.legal_status),
    harm_types: (c.harm_types ?? []).map((h) => label('harm_types', h)) },
  definitions: { legal_status: META.enums.legal_status.find((s) => s.code === c.legal_status)?.definition ?? null, evidence_grade: META.enums.evidence_grade.find((s) => s.code === c.evidence_grade)?.definition ?? null },
  sources: c.sources.map((s) => ({ url: s.url, title: s.title, publisher: s.publisher, type_label: label('source_type', s.type), date: s.date, establishes_status: s.url === c.status_source_url })),
  timeline: c.timeline.map((t) => ({ date: t.date, event: t.event })), corrections: c.corrections.map((x) => ({ date: x.date, note: x.note })) });
const change = (c, kind, note, who) => { c.changes.unshift({ id: Date.now(), change: kind, date: ago(0), note, created_by: who }); c.public_updated_at = ago(0); };

export function incidentsDemo({ method, p, seg, q, body, me, can, ok, bad, log }) {
  if (seg[0] !== 'incidents') return null;
  if (!can('incidents')) return bad(403, 'not_allowed');
  const admin = me.role === 'admin', who = me.name;
  const s1 = seg[1], s2 = seg[2], s3 = seg[3];
  const count = (st) => cases.filter((c) => c.state === st).length;
  const nextRun = () => { const n = new Date(); return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + 1, 1, 0)).toISOString(); };

  if (!s1) {
    const open = runs.find((r) => r.status === 'queued') ?? null, last = runs.find((r) => r.status !== 'queued') ?? null;
    const recent = cases.flatMap((c) => c.history.filter((h) => !['imported', 'import_update'].includes(h.action)).map((h) => ({ at: h.at, actor: h.actor, action: h.action, note: h.note, id: c.id, title: c.title }))).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10);
    return ok({ counts: { total: cases.length, by_state: META.enums.state.map((s) => ({ code: s.code, label: s.label, n: count(s.code) })),
        by_status_group: META.status_groups.map((g) => ({ code: g.code, label: g.label, n: cases.filter((c) => c.state !== 'rejected' && groupOf(c.legal_status) === g.code).length, published: cases.filter((c) => c.state === 'published' && groupOf(c.legal_status) === g.code).length })) },
      attention: { review_overdue: cases.filter((c) => c.review_overdue).length, candidates_possible_duplicates: candidates.filter((k) => k.state === 'new' && k.possible_duplicates.length).length,
        status_review_due: cases.filter((c) => c.status_review_due).length, broken_links: cases.filter((c) => c.state === 'published' && c.sources.some((s) => s.ok === false)).length, dead_primary_source: cases.filter((c) => c.dead_primary_source).length,
        candidates: candidates.filter((k) => k.state === 'new').length, import_pending: 0, held: cases.filter((c) => c.hold_reason && c.state !== 'published').length, in_review: count('in_review') },
      import: { snapshot: '2026-11', cases: cases.length }, schedule: { enabled: true, day: 1, hour_utc: 0, next_scheduled: nextRun(), status_review_months: settings.statusReviewMonths, note: 'Sample.' },
      worker: { last_tick: ago(0.01), last_ok_tick: ago(0.01), job_paused: false }, current: open, last_run: last, runs: runs.map(({ log: _l, feeds: _f, ...r }) => r), recent, files: [], can: { publish: true, publish_anyway: admin, save_anyway: admin, bulk_unpublish: admin, delete: admin } });
  }
  if (s1 === 'meta') return ok(META);
  if (s1 === 'run' && method === 'POST') {
    const open = runs.find((r) => r.status === 'queued');
    if (open) return ok({ created: false, run: open });
    const r = { id: runs.length + 1, period: new Date().toISOString().slice(0, 7), trigger: 'manual', status: 'queued', requested_by: who, requested_at: ago(0), started_at: null, finished_at: null, stats: {}, error: null, feeds: [], log: [] };
    runs.unshift(r); log('queued the monthly check of the AI Incident Map', String(r.id)); return ok({ created: true, run: r }, 201);
  }
  if (s1 === 'runs') { const r = runs.find((x) => String(x.id) === s2); return r ? ok(r) : bad(404, 'not_found'); }

  if (s1 === 'cases' && !s2 && method === 'GET') {
    let list = cases.filter((c) => (q.attention === '1' ? attention(c) : q.review === 'overdue' ? c.review_overdue : !q.state || c.state === q.state) && (!q.held || c.hold_reason) && (!q.country || c.country === q.country) && (!q.status_group || groupOf(c.legal_status) === q.status_group) && (!q.grade || c.evidence_grade === q.grade)
      && (!q.q || `${c.title} ${c.deployer} ${c.id} ${c.key}`.toLowerCase().includes(q.q.toLowerCase())));
    list = list.sort((a, b) => (b.state === 'in_review') - (a.state === 'in_review') || a.country.localeCompare(b.country) || a.title.localeCompare(b.title));
    const page = Math.max(1, Number(q.page) || 1);
    const countries = [...new Set(cases.map((c) => c.country))].sort().map((code) => ({ code, name: cname(code), n: cases.filter((c) => c.country === code).length }));
    return ok({ total: list.length, page, pageSize: 30, items: list.slice((page - 1) * 30, page * 30).map((c) => ({ ...listItem(c), labels: { ...listItem(c).labels, status_group: null } })),
      can: { publish_anyway: admin, bulk_unpublish: admin },
      counts: { by_state: Object.fromEntries(META.enums.state.map((s) => [s.code, count(s.code)])), attention: cases.filter(attention).length, held: cases.filter((c) => c.hold_reason).length }, countries });
  }
  if (s1 === 'cases' && !s2 && method === 'POST') {
    if (!body?.title || !/^[A-Za-z]{2}$/.test(body?.country ?? '')) return bad(400, 'invalid');
    const cand = body.candidate_id ? candidates.find((k) => k.id === body.candidate_id) : null;
    if (cand?.possible_duplicates?.length && !body.confirm_not_duplicate) return bad(409, 'possible_duplicate', { matches: cand.possible_duplicates });
    const id = 'IM-' + Math.floor(Math.random() * 0xffffff).toString(16).toUpperCase().padStart(6, '0');
    const c = { id, key: `${body.country.toLowerCase()}-${body.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 80)}`, collector: null, title: body.title, case_name: null, summary: '', what_the_system_did: '', country: body.country.toUpperCase(), other_countries: [],
      place: null, lat: null, lon: null, date_start: null, date_key: null, sector: null, system_name: null, system_type: null, ai_involved: null, deployer: '', deployer_type: null, developer: null, harm_types: [], affected_groups: [], protected_grounds: [],
      people_affected: null, legal_status: null, status_as_of: null, outcome: null, sanction_amount: null, sanction_currency: null, subject_position: null, evidence_grade: null, related: [], collector_confidence: null, review_note: null,
      state: 'candidate', state_reason: null, hold_reason: null, editor_notes: null, status_source_url: cand?.url ?? null, edited_fields: [], edited_at: ago(0), edited_by: who, import_snapshot: null, imported_at: null, import_pending: null, status_review_due: false,
      dead_primary_source: false, created_by: who, created_at: ago(0), updated_at: ago(0), published_at: null, published_by: null, first_published_at: null, public_updated_at: null,
      sources: cand ? [{ id: Date.now(), position: 0, url: cand.url, title: cand.title, publisher: cand.publisher, type: null, date: cand.published_at.slice(0, 10), language: null, supports: null, quote: null, retrieved_at: cand.fetched_at, http_status: 200, last_checked: null, ok: null, check_note: null }] : [],
      timeline: [], corrections: [], changes: [], history: [hist(who, 'created', ago(0), cand ? `Started from a candidate of the monthly intake: ${cand.url}` : 'Started from scratch in the admin panel.')] };
    if (!META.country_names[c.country]) META.country_names[c.country] = c.country;
    cases.push(c);
    if (cand) Object.assign(cand, { state: 'promoted', promoted_case_id: id, decided_by: who, decided_at: ago(0) });
    log('started a case in the AI Incident Map', id);
    return ok({ id }, 201);
  }
  if (s1 === 'reviewers') return ok({ items: [{ id: '00000000-0000-4000-8000-000000000001', name: who, role: me.role }, { id: '00000000-0000-4000-8000-000000000002', name: 'Demo analyst A', role: 'analyst' }] });
  if (s1 === 'cases' && s3 === 'reviewer' && method === 'PUT') {
    const c = cases.find((x) => x.id === s2);
    if (!c) return bad(404, 'not_found');
    const name = body?.reviewer_id === '00000000-0000-4000-8000-000000000002' ? 'Demo analyst A' : body?.reviewer_id ? who : null;
    if (c.reviewer !== name) c.history.unshift(hist(who, 'reviewer', ago(0), name ? `Reviewer: ${name}` : 'Reviewer removed.'));
    c.reviewer = name; log('assigned the reviewer of a case of the AI Incident Map', c.id); return ok({ ok: true, reviewer: name });
  }
  if (s1 === 'cases' && s3 === 'reviewed' && method === 'POST') {
    const c = cases.find((x) => x.id === s2);
    if (!c) return bad(404, 'not_found');
    Object.assign(c, { last_reviewed_at: ago(0), last_reviewed_by: who }); refreshReview();
    c.history.unshift(hist(who, 'reviewed', ago(0), body?.note ? `Periodic review: ${body.note}` : 'Periodic review done.'));
    log('marked a case of the AI Incident Map reviewed', c.id);
    return ok({ ok: true, reviewer: c.reviewer, last_reviewed_at: c.last_reviewed_at, last_reviewed_by: who, next_review_at: c.next_review_at, review_overdue: c.review_overdue });
  }
  if (s1 === 'cases' && s2 === 'bulk' && method === 'POST') {
    // As on the server: unpublishing several cases at once is for an admin only and asks for a reason.
    if (body?.action === 'unpublish' && !admin) return bad(403, 'not_allowed', { message: 'Only an admin can unpublish several cases at once.' });
    if ((body?.action === 'reject' || body?.action === 'unpublish') && !body.dry && !(body?.reason?.trim().length >= 5)) return bad(400, 'reason_required');
    const results = (body?.ids ?? []).map((id) => {
      const c = cases.find((x) => x.id === id);
      if (!c) return { id, title: null, state: null, ok: false, open: [], error: 'not_found' };
      const base = { id, title: c.title, deployer: c.deployer, legal_status: label('legal_status', c.legal_status), state: c.state };
      if (body.action === 'publish') {
        const open = checklist(c).filter((x) => !x.ok).map((x) => x.text);
        if (c.state === 'published') return { ...base, ok: false, open: [], error: 'already_published' };
        if (open.length && !(body.anyway && admin)) return { ...base, ok: false, open, error: 'checklist_open' };
        if (!body.dry) doPublish(c, who, open);
        return { ...base, ok: true, open, state: body.dry ? c.state : 'published' };
      }
      if (body.action === 'unpublish') {
        if (c.state !== 'published') return { ...base, ok: false, open: [], error: 'wrong_state' };
        if (!body.dry) { c.history.unshift(hist(who, 'unpublished', ago(0), body.reason ?? null, [{ field: 'state', label: 'State', from: 'published', to: 'unpublished' }])); change(c, 'withdrawn', null, who);
          Object.assign(c, { state: 'unpublished', state_reason: body.reason ?? null, published_at: null, published_by: null }); }
        return { ...base, ok: true, open: [], state: body.dry ? c.state : 'unpublished' };
      }
      if (c.state === 'published') return { ...base, ok: false, open: [], error: 'wrong_state' };
      if (!body.dry) { c.history.unshift(hist(who, 'rejected', ago(0), body.reason ?? null, [{ field: 'state', label: 'State', from: c.state, to: 'rejected' }])); c.state = 'rejected'; c.state_reason = body.reason ?? null; }
      return { ...base, ok: true, open: [], state: body.dry ? c.state : 'rejected' };
    });
    const done = results.filter((r) => r.ok).length;
    if (!body.dry && done) log(`${body.action === 'publish' ? 'published' : body.action === 'unpublish' ? 'unpublished' : 'rejected'} ${done} cases of the AI Incident Map`);
    return ok({ dry: !!body.dry, action: body.action, done, skipped: results.length - done, results, can_override: admin });
  }
  if (s1 === 'cases' && s2) {
    const c = cases.find((x) => x.id === s2);
    if (!c) return bad(404, 'not_found');
    if (!s3 && method === 'GET') return ok(full(c, admin));
    if (s3 === 'preview') return ok(publicCase(c));
    if (!s3 && method === 'DELETE') { if (!admin) return bad(403, 'not_allowed'); if (c.first_published_at) return bad(409, 'was_published'); cases.splice(cases.indexOf(c), 1); log('deleted a never-published case of the AI Incident Map', c.id); return ok({ ok: true }); }
    if (!s3 && method === 'PUT') {
      if (body?.fields != null && (typeof body.fields !== 'object' || Array.isArray(body.fields))) return bad(400, 'invalid', { fields: ['fields'] });
      if (body?.fields && 'legal_status' in body.fields) return bad(400, 'use_status_change');
      if (body?.fields?.key !== undefined && body.fields.key !== c.key) return bad(400, 'key_immutable', { message: 'The key of a case cannot be changed after it is created: the import recognises the case by it.' });
      // As on the server: an edit that would open a checklist item of a PUBLISHED case is refused (409) unless an admin saves anyway.
      const next = { ...c, ...(body?.fields ?? {}), ...(body?.sources ? { sources: body.sources.map((x) => c.sources.find((y) => y.url === x.url) ?? { ...x, http_status: null, last_checked: null, ok: null }) } : {}) };
      const refused = guard(c, next, body, admin);
      if (refused.response) return refused.response;
      const changed = [], fields = [];
      for (const [f, v] of Object.entries(body?.fields ?? {})) if (JSON.stringify(c[f] ?? null) !== JSON.stringify(v ?? null)) { fields.push({ field: f, label: META.fields[f] ?? f, from: c[f] ?? null, to: v ?? null }); c[f] = v; changed.push(f); }
      if (body?.sources) { fields.push({ field: 'sources', label: 'Sources', from: c.sources.map((s) => s.url), to: body.sources.map((s) => s.url) });
        c.sources = body.sources.map((s, k) => ({ ...(c.sources.find((x) => x.url === s.url) ?? { id: Date.now() + k, http_status: null, last_checked: null, ok: null, check_note: null, retrieved_at: null }), ...s, position: k })); changed.push('sources'); }
      if (body?.timeline) { fields.push({ field: 'timeline', label: 'Timeline', from: c.timeline.map((t) => t.event), to: body.timeline.map((t) => t.event) }); c.timeline = body.timeline.map((t, k) => ({ id: Date.now() + k, position: k, date: t.date, event: t.event, source_index: t.source })); changed.push('timeline'); }
      if (!changed.length) return ok({ ok: true, changed: [] });
      c.edited_fields = [...new Set([...c.edited_fields, ...changed])]; c.edited_at = c.updated_at = ago(0); c.edited_by = who;
      c.history.unshift(hist(who, refused.open.length ? 'edited_anyway' : 'edited', ago(0), [body.public_note, refused.open.length ? `Saved although the checklist of this published case now has open items: ${refused.open.map((x) => x.text).join(' | ')}` : null].filter(Boolean).join(' — ') || null, fields));
      const internal = ['editor_notes', 'review_note', 'collector_confidence', 'hold_reason', 'key'];
      const pub = changed.filter((f) => !internal.includes(f));
      if (c.state === 'published' && pub.length) change(c, 'updated', body.public_note || `Updated: ${pub.map((f) => (META.fields[f] ?? f).toLowerCase()).join(', ')}.`, who);
      log(refused.open.length ? 'edited a published case of the AI Incident Map although its checklist now has open items' : 'edited a case of the AI Incident Map', c.id);
      return ok({ ok: true, changed, ...(refused.open.length ? { open: refused.open.map((x) => x.text) } : {}) });
    }
    if (method !== 'POST' && !(method === 'DELETE' && s3 === 'corrections')) return bad(404, 'not_found');
    if (s3 === 'publish') {
      if (c.state === 'published') return ok({ id: c.id, state: 'published', already: true, open: [] });
      const open = checklist(c).filter((x) => !x.ok).map((x) => x.text);
      if (open.length && !(body?.anyway && admin)) return bad(409, 'checklist_open', { open, canOverride: admin });
      doPublish(c, who, open); log(open.length ? 'published a case of the AI Incident Map although its checklist had open items' : 'published a case of the AI Incident Map', c.id);
      return ok({ id: c.id, state: 'published', already: false, open });
    }
    if (['unpublish', 'reject', 'reopen', 'to-candidate'].includes(s3)) {
      const to = { unpublish: 'unpublished', reject: 'rejected', reopen: 'in_review', 'to-candidate': 'candidate' }[s3];
      if ((s3 === 'unpublish' || s3 === 'reject') && !(body?.reason?.trim().length >= 5)) return bad(400, 'reason_required');
      if ((s3 === 'unpublish') !== (c.state === 'published')) return bad(409, 'wrong_state');
      c.history.unshift(hist(who, s3 === 'unpublish' ? 'unpublished' : s3 === 'reject' ? 'rejected' : 'reopened', ago(0), body?.reason ?? null, [{ field: 'state', label: 'State', from: c.state, to }]));
      if (s3 === 'unpublish') { change(c, 'withdrawn', null, who); c.published_at = c.published_by = null; }
      c.state = to; c.state_reason = body?.reason ?? null;
      log(`${s3 === 'unpublish' ? 'unpublished' : s3 === 'reject' ? 'rejected' : 'reopened'} a case of the AI Incident Map`, c.id);
      return ok({ id: c.id, state: to });
    }
    if (s3 === 'status') {
      if (!body?.legal_status || !body?.status_as_of || !/^https?:\/\//.test(body?.source_url ?? '')) return bad(400, 'invalid', { message: 'The source of the new status must be a web address.' });
      const was = c.legal_status, changedStatus = was !== body.legal_status;
      const after = { ...c, legal_status: body.legal_status, status_as_of: body.status_as_of, status_source_url: body.source_url, ...(body.subject_position !== undefined ? { subject_position: body.subject_position } : {}),
        sources: c.sources.some((s) => s.url === body.source_url) ? c.sources : [...c.sources, { url: body.source_url, http_status: null, ok: null, last_checked: null }] };
      const refused = guard(c, after, body, admin);
      if (refused.response) return refused.response;
      if (!c.sources.some((s) => s.url === body.source_url)) c.sources.push({ id: Date.now(), position: c.sources.length, url: body.source_url, title: body.source_title ?? null, publisher: body.source_publisher ?? null, type: body.source_type ?? null, date: body.status_as_of,
        language: null, supports: `Establishes the legal status: ${label('legal_status', body.legal_status)}.`, quote: null, retrieved_at: ago(0), http_status: null, last_checked: null, ok: null, check_note: null });
      Object.assign(c, { legal_status: body.legal_status, status_as_of: body.status_as_of, status_source_url: body.source_url, status_review_due: false });
      c.history.unshift(hist(who, changedStatus ? 'status_changed' : 'status_confirmed', ago(0), body.note ?? null, [{ field: 'legal_status', label: 'Legal status', from: was, to: body.legal_status }]));
      if (c.state === 'published') change(c, changedStatus ? 'status_changed' : 'updated', changedStatus ? `Legal status changed from "${label('legal_status', was)}" to "${label('legal_status', body.legal_status)}" (as of ${body.status_as_of}).${body.note ? ` ${body.note}` : ''}` : body.note || `Legal status confirmed as of ${body.status_as_of}.`, who);
      log('changed the legal status of a case in the AI Incident Map', c.id);
      return ok({ ok: true, changed: changedStatus });
    }
    if (s3 === 'corrections' && method === 'POST') {
      if (!(body?.note?.trim().length >= 10)) return bad(400, 'invalid');
      c.corrections.unshift({ id: Date.now(), date: new Date().toISOString().slice(0, 10), note: body.note, created_by: who, created_at: ago(0) });
      c.history.unshift(hist(who, 'corrected', ago(0), body.note));
      if (c.state === 'published') change(c, 'corrected', body.note, who);
      return ok({ ok: true }, 201);
    }
    if (s3 === 'corrections' && method === 'DELETE') { if (!admin) return bad(403, 'not_allowed'); c.corrections = c.corrections.filter((x) => String(x.id) !== seg[4]); c.history.unshift(hist(who, 'correction_removed', ago(0))); return ok({ ok: true }); }
    if (s3 === 'notes') { if (!body?.text?.trim()) return bad(400, 'invalid'); c.history.unshift(hist(who, 'note', ago(0), body.text)); return ok({ ok: true }, 201); }
    if (s3 === 'flags') { c.status_review_due = false; c.history.unshift(hist(who, 'flag', ago(0), 'Status review flag cleared without a change.')); return ok({ ok: true }); }
    if (s3 === 'import-pending') { c.import_pending = null; return ok({ ok: true }); }
    if (s3 === 'check-links') {
      // The demo opens nothing: an address that contains "broken" or "gone" counts as dead, "blocked" as not judged, the rest as open.
      const results = c.sources.map((x) => { const okv = /broken|gone|404/.test(x.url) ? false : /blocked|403/.test(x.url) ? null : true;
        Object.assign(x, { ok: okv, http_status: okv === true ? 200 : okv === false ? 404 : 403, last_checked: ago(0), check_note: okv === true ? null : okv === false ? 'HTTP 404' : 'HTTP 403: the site refuses automatic readers; check by hand' });
        return { url: x.url, ok: okv, status: x.http_status, note: x.check_note, checked: true }; });
      c.dead_primary_source = c.sources[0]?.ok === false;
      const cnt = (v) => results.filter((r) => r.ok === v).length;
      c.history.unshift(hist(who, 'link_check', ago(0), `Links checked by hand: ${cnt(true)} open, ${cnt(false)} do not open, ${cnt(null)} could not be judged.`));
      log('checked the links of a case of the AI Incident Map', c.id);
      const f = full(c, admin);
      return ok({ checked: results.length, ok: cnt(true), broken: cnt(false), unknown: cnt(null), results, sources: f.sources, checklist: f.checklist, checklist_open: f.checklist_open });
    }
    return bad(404, 'not_found');
  }

  if (s1 === 'candidates' && (s2 === 'submit' || s2 === 'upload') && method === 'POST') {
    // Demo: nothing is fetched or stored; the candidate is a sample row on an example.org address.
    if (s2 === 'submit' && !/^https?:\/\//.test(body?.url ?? '')) return bad(400, 'invalid', { message: 'A public http(s) address is needed.' });
    const url = s2 === 'submit' ? body.url.trim() : `upload:sha256:demo-${Date.now()}`;
    if (candidates.some((k) => k.url === url) || cases.some((c) => c.sources.some((x) => x.url === url))) return bad(409, 'duplicate', { message: 'Sample: already known' });
    const k = { id: candidates.length + 1, title: (body?.title || q.title || q.name || url).slice(0, 400), url, summary: null, publisher: body?.publisher || q.publisher || null, feed_id: null, feed_name: null, country: null, matched_keywords: [],
      published_at: null, fetched_at: ago(0), state: 'new', promoted_case_id: null, decided_by: null, decided_at: null, origin: 'manual', document_id: null, possible_duplicates: [], submitted_by: who, note: body?.note || q.note || null };
    candidates.unshift(k); log(s2 === 'submit' ? 'submitted a source to the AI Incident Map intake' : 'uploaded a document to the AI Incident Map intake', String(k.id));
    return ok({ id: k.id, url, title: k.title, document_id: null, storage: s2 === 'upload' || body?.keep_copy ? 'raw_stored' : 'metadata_only', matched_keywords: [], possible_duplicates: [] }, 201);
  }
  if (s1 === 'candidates' && !s2) {
    const state = ['new', 'dismissed', 'promoted'].includes(q.state) ? q.state : 'new';
    const list = candidates.filter((k) => k.state === state && (!q.origin || k.origin === q.origin) && (!q.q || `${k.title} ${k.publisher} ${k.url}`.toLowerCase().includes(q.q.toLowerCase())));
    return ok({ total: list.length, page: 1, pageSize: 30, state, items: list, counts: Object.fromEntries(['new', 'dismissed', 'promoted'].map((s) => [s, candidates.filter((k) => k.state === s).length])), feeds: [] });
  }
  if (s1 === 'candidates' && s2 === 'decide' && method === 'POST') {
    let n = 0;
    for (const k of candidates) if ((body?.ids ?? []).includes(k.id) && k.state === (body.action === 'dismiss' ? 'new' : 'dismissed')) { Object.assign(k, { state: body.action === 'dismiss' ? 'dismissed' : 'new', decided_by: who, decided_at: ago(0) }); n++; }
    if (n) log(`${body.action === 'dismiss' ? 'dismissed' : 'restored'} ${n} candidates of the AI Incident Map intake`);
    return ok({ ok: true, changed: n });
  }
  if (s1 === 'feeds' && !s2 && method === 'GET') return ok({ feeds: [...feeds].sort((a, b) => b.enabled - a.enabled || a.position - b.position), settings: { ...settings, linkGapMs: 1500 } });
  if (s1 === 'feeds' && !s2 && method === 'POST') {
    if (!body?.name || !/^https?:\/\//.test(body?.url ?? '')) return bad(400, 'invalid', { message: 'A feed needs a name and a public web address (not localhost or an internal address).' });
    if (/^https?:\/\/(localhost|127\.|10\.|192\.168\.|169\.254\.|\[)/i.test(body.url)) return bad(400, 'invalid', { message: 'A feed needs a name and a public web address (not localhost or an internal address).' });
    if (feeds.some((f) => f.url === body.url)) return bad(409, 'already_there');
    const f = { id: `feed-${feeds.length + 1}`, ...body, enabled: true, disabled_reason: null, position: feeds.length, last_fetched_at: null, last_status: null, last_error: null, last_items: null, last_matches: null, candidates: 0, waiting: 0, created_at: ago(0) };
    feeds.push(f); log('added a feed to the AI Incident Map intake', f.name); return ok({ id: f.id }, 201);
  }
  if (s1 === 'feeds' && s2) {
    const f = feeds.find((x) => x.id === s2);
    if (!f) return bad(404, 'not_found');
    if (method === 'DELETE') { feeds = feeds.filter((x) => x !== f); log('removed a feed from the AI Incident Map intake', f.name); return ok({ ok: true }); }
    Object.assign(f, body); if (f.enabled) f.disabled_reason = null; else f.disabled_reason = f.disabled_reason ?? `Switched off by ${who}.`;
    return ok({ ok: true });
  }
  if (s1 === 'settings' && method === 'PUT') {
    if ((body?.reviewMonths || body?.duplicateWindowDays) && !['admin', 'super_admin'].includes(me.role)) return bad(403, 'not_allowed', { message: 'Review intervals are changed by an administrator.' });
    settings = { ...settings, ...body, reviewMonths: { ...settings.reviewMonths, ...(body?.reviewMonths ?? {}) } }; refreshReview(); log('changed the settings of the AI Incident Map monthly check'); return ok({ ok: true, settings }); }
  return bad(404, 'not_found');
}
/** The server's rule for a published case: which checklist items would this edit open, and may this person save anyway? */
function guard(c, next, body, admin) {
  if (c.state !== 'published') return { open: [] };
  const was = new Set(checklist(c).filter((x) => !x.ok).map((x) => x.id));
  const open = checklist(next).filter((x) => !x.ok && !was.has(x.id));
  if (open.length && !(body?.anyway && admin)) return { open, response: bad(409, 'checklist_would_open', { open: open.map((x) => x.text), open_items: open.map((x) => ({ id: x.id, text: x.text, hint: x.hint ?? null })), canOverride: admin,
    message: 'This case is published. With this change it would no longer pass the pre-publication checklist.' }) };
  return { open };
}
function doPublish(c, who, open) {
  c.history.unshift(hist(who, open.length ? 'published_anyway' : 'published', ago(0), open.length ? `Published with open checklist items: ${open.join(' | ')}` : null, [{ field: 'state', label: 'State', from: c.state, to: 'published' }]));
  c.changes.unshift({ id: Date.now(), change: 'added', date: ago(0), note: c.first_published_at ? 'Published again.' : null, created_by: who });
  Object.assign(c, { state: 'published', published_at: ago(0), published_by: who, first_published_at: c.first_published_at ?? ago(0), public_updated_at: ago(0), state_reason: null });
}

/** Figures of the Incident Map for the "Databases: updates" page. */
export const incidentsSummary = () => ({ published: cases.filter((c) => c.state === 'published').length, in_review: cases.filter((c) => c.state === 'in_review').length, candidates: candidates.filter((k) => k.state === 'new').length,
  last_run: runs[0], running: runs.some((r) => r.status === 'queued'), queue: (who) => { if (runs.some((r) => r.status === 'queued')) return false;
    runs.unshift({ id: runs.length + 1, period: new Date().toISOString().slice(0, 7), trigger: 'manual', status: 'queued', requested_by: who, requested_at: ago(0), started_at: null, finished_at: null, stats: {}, error: null, feeds: [], log: [] }); return true; } });
export { TEAM };
