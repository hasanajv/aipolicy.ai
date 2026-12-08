// Demo backend for the Commitments Tracker (Frontier AI & Commitments Observatory; Monday prompt of 7 Dec 2026, Phase 2 B):
// SAMPLE DATA ONLY, marked demo. Every organisation, instrument, quote and address below is invented for the demo build
// (names end in "(sample)", addresses are on example.org); nothing is fetched, saved or sent, and reloading resets
// everything. Real promises come from the research importer (npm run commitments-tracker:import) and
// /admin/api/commitments-tracker.
const V = (o) => Object.entries(o).map(([code, label]) => ({ code, label }));
const F = (name, label, kind, table, extra = {}) => ({ name, label, kind, table, public: true, required: false, help: null, entity: null, vocab: null, filter: false, ...extra });
const day = (d) => { const t = new Date(); t.setDate(t.getDate() - d); return t.toISOString(); };
const inDays = (d) => { const t = new Date(); t.setDate(t.getDate() + d); return t.toISOString().slice(0, 10); };
export const CT_STATUS = V({ kept: 'Kept', partly_kept: 'Partly kept', not_kept: 'Not kept', withdrawn: 'Withdrawn', not_yet_assessed: 'Not yet assessed', not_yet_due: 'Not yet due', extended: 'Extended' });
export const CT_TOPIC = V({ security_testing: 'Security testing', information_sharing: 'Information sharing', transparency: 'Transparency', watermarking: 'Watermarking', risk_thresholds: 'Risk thresholds', incident_reporting: 'Incident reporting', other: 'Other' });
export const CT_ORG = V({ company: 'Company', government: 'Government', international_group: 'International group' });
export const CT_FIELDS = [
  F('title', 'Title (our neutral words)', 'text', 'common', { required: true }), F('country', 'Country of the organisation', 'country', 'common', { filter: true }),
  F('organisation_name', 'Who made it', 'text', 'specific', { required: true }), F('organisation_type', 'Kind of organisation', 'enum', 'specific', { vocab: CT_ORG, required: true, filter: true }),
  F('instrument_name', 'Where it was made (instrument)', 'text', 'specific', { required: true }), F('instrument_url', 'Instrument (official link)', 'url', 'specific', { required: true }),
  F('promise_quote', 'The promise, in its own words', 'longtext', 'specific', { required: true }), F('promise_summary', 'In one line (our words)', 'text', 'specific'),
  F('topic', 'Topic', 'enum', 'specific', { vocab: CT_TOPIC, required: true, filter: true }), F('check_by_date', 'Check-by date', 'date', 'specific'),
  F('assessed_status', 'Status as assessed (internal)', 'enum', 'specific', { vocab: CT_STATUS, public: false, required: true, filter: true }),
  F('assessed_evidence_url', 'Evidence (address, internal)', 'url', 'specific', { public: false }), F('status', 'Status (shown publicly; set automatically)', 'enum', 'specific', { vocab: CT_STATUS, filter: true }),
  F('check_status', 'Independent check', 'enum', 'specific', { public: false, vocab: V({ passed: 'Passed', uncertain: 'Uncertain', failed: 'Failed' }) }),
];
const promise = (id, o) => ({ id, dataset: 'commitments-tracker', record_type: 'ctr_promises', summary: '', other_countries: [], jurisdiction: null, date_key: '2023-07-21', events: [], links: [], claims: [],
  source_claims: 0, created_by_kind: 'system', origin: 'research:commitments-tracker', review_note: null, editor_notes: null, reviewer: null, next_review_at: null, record_version: 1, updated_at: day(1), created_at: day(1),
  organisation_type: 'company', country: 'US', instrument_name: 'Sample voluntary commitments (sample)', instrument_url: 'https://instrument.example.org/commitments', instrument_item: '1', topic: 'security_testing',
  promise_quote: 'The companies commit to internal and external security testing of their AI systems before release (sample).', check_status: 'passed', check_by_date: null, not_kept_accepted_at: null,
  sources: [{ url: 'https://instrument.example.org/commitments', title: 'Sample commitments (sample)', publisher: 'Sample government (sample)', source_type: 'instrument', role: 'supporting', ok: true, quote: 'The companies commit to … (sample).' }], ...o });
export const CT_RECORDS = [
  promise('CT-0000SA01', { title: 'Sample Lab A (sample) — Sample voluntary commitments: test before release (sample)', state: 'published', approval_basis: 'owner_decision', published_at: day(1), organisation_name: 'Sample Lab A (sample)',
    assessed_status: 'kept', status: 'kept', assessed_evidence_url: 'https://lab-a.example.org/report', date_assessed: '2026-12-05' }),
  promise('CT-0000SA02', { title: 'Sample Lab B (sample) — Sample voluntary commitments: test before release (sample)', state: 'published', approval_basis: 'owner_decision', published_at: day(1), organisation_name: 'Sample Lab B (sample)',
    assessed_status: 'not_kept', status: 'not_yet_assessed', assessed_evidence_url: 'https://regulator.example.org/finding' }),
  promise('CT-0000SA03', { title: 'Sample Lab C (sample) — Sample framework: report on thresholds (sample)', state: 'candidate', organisation_name: 'Sample Lab C (sample)', instrument_name: 'Sample safety framework (sample)', topic: 'risk_thresholds',
    assessed_status: 'not_yet_due', status: 'not_yet_due', check_by_date: inDays(20), check_status: 'uncertain', held_reason: 'The independent check could not find the report date on the framework page (sample).' }),
  promise('CT-0000SA04', { title: 'Sample summit (sample) — Sample declaration: share incident information (sample)', state: 'published', approval_basis: 'person', published_at: day(30), organisation_name: 'Sample summit (sample)', organisation_type: 'international_group', country: 'INT',
    instrument_name: 'Sample summit declaration (sample)', topic: 'incident_reporting', assessed_status: 'not_yet_assessed', status: 'not_yet_assessed', check_by_date: inDays(-10) }),
];
const RISK = { 'CT-0000SA02': ['high', 0, ['"not kept" not yet accepted: for the independent judges (shown as "not yet assessed")']], 'CT-0000SA03': ['high', 0, ['held', 'independent check: uncertain']], 'CT-0000SA01': ['low', 2, []], 'CT-0000SA04': ['medium', 1, ['past its check-by date, not yet assessed']] };
const lbl = (vs, c) => vs.find((v) => v.code === c)?.label ?? null;
const queueOf = (r) => (r.state === 'published' && r.assessed_status === 'not_kept' && !r.not_kept_accepted_at ? 'not_kept' : r.state === 'published' && r.approval_basis === 'owner_decision' ? 'awaiting_review'
  : ['candidate', 'in_review'].includes(r.state) ? (r.held_reason ? 'held' : 'waiting') : null);
const item = (r) => ({ id: r.id, title: r.title, organisation_name: r.organisation_name, organisation_type: r.organisation_type, instrument_name: r.instrument_name, instrument_item: r.instrument_item, topic: r.topic,
  assessed_status: r.assessed_status, assessed_status_label: lbl(CT_STATUS, r.assessed_status), status: r.status, status_label: lbl(CT_STATUS, r.status), check_by_date: r.check_by_date, state: r.state, queue: queueOf(r),
  hold_reason: r.held_reason ?? null, check_status: r.check_status, risk: RISK[r.id]?.[0] ?? 'low', risk_rank: RISK[r.id]?.[1] ?? 2, risk_reasons: RISK[r.id]?.[2] ?? [], published_at: r.published_at ?? null,
  evidence_url: r.assessed_evidence_url ?? null, sources: r.sources.length });
// met: the REAL on/off state of the public pages (website switch files, read when the demo was built); the figures are samples
const status = () => ({ met: typeof __PUBLIC_SWITCHES__ !== 'undefined' && (__PUBLIC_SWITCHES__ ?? []).find((x) => x.key === 'commitmentsTracker')?.on === true, sample: true, expected: 280, covered: CT_RECORDS.filter((r) => r.state === 'published').length, published: CT_RECORDS.filter((r) => r.state === 'published').length,
  instruments: [{ key: 'us_voluntary_2023', label: 'White House voluntary commitments (July and September 2023)', signatories: 15, items: 8, expected: 120, covered: 2, missing: [] },
    { key: 'seoul_frontier_2024', label: 'Frontier AI Safety Commitments (Seoul, May 2024)', signatories: 20, items: 8, expected: 160, covered: 0, missing: [] }] });
const HISTORY = { 'CT-0000SA02': [{ id: 1, assessed_status: 'not_kept', status: 'not_yet_assessed', evidence_url: 'https://regulator.example.org/finding', evidence_quote: 'The company did not test before release (sample).', assessed_on: '2026-12-05', not_kept_accepted: false, changed_at: day(1) }],
  'CT-0000SA01': [{ id: 2, assessed_status: 'kept', status: 'kept', evidence_url: 'https://lab-a.example.org/report', evidence_quote: 'We tested the model before release (sample).', assessed_on: '2026-12-05', not_kept_accepted: false, changed_at: day(1) }] };

export function commitmentsDemo({ method, seg, body, can, ok, bad, log, me }) {
  if (seg[0] !== 'commitments-tracker') return null;
  if (!can('observatories')) return bad(403, 'not_allowed');
  if (method === 'GET' && seg[1] === 'review') {
    const items = CT_RECORDS.filter(queueOf).map(item).sort((a, b) => a.risk_rank - b.risk_rank);
    return ok({ items, counts: Object.fromEntries(['not_kept', 'awaiting_review', 'held', 'waiting'].map((q) => [q, items.filter((i) => i.queue === q).length])), status: status() });
  }
  if (method === 'GET' && seg[1] === 'due-soon') {
    const today = new Date().toISOString().slice(0, 10), until = inDays(60);
    return ok({ days: 60, items: CT_RECORDS.filter((r) => r.check_by_date && ((r.check_by_date >= today && r.check_by_date <= until) || (r.check_by_date < today && ['not_yet_assessed', 'not_yet_due'].includes(r.assessed_status))))
      .map((r) => ({ ...item(r), due: r.check_by_date < today ? 'overdue' : 'due_soon' })) });
  }
  if (method === 'GET' && seg[1] === 'status') return ok(status());
  if (method === 'GET' && seg[1] === 'review.xlsx') { log('downloaded the Commitments Tracker review list (sample)'); return { ok: true, status: 200, blob: new Blob(['id,organisation,queue,risk\r\n', ...CT_RECORDS.filter(queueOf).map((r) => `${r.id},"${r.organisation_name}",${queueOf(r)},${RISK[r.id]?.[0] ?? 'low'}\r\n`)], { type: 'text/csv' }), name: 'commitments-tracker-review-demo.csv' }; }
  if (method === 'GET' && seg[1] === 'records' && seg[3] === 'status-history') return ok({ id: seg[2], items: HISTORY[seg[2]] ?? [] });
  if (method === 'POST' && seg[1] === 'records' && seg[2] && seg[3]) {
    const r = CT_RECORDS.find((x) => x.id === seg[2]);
    if (!r) return bad(404, 'not_found');
    const a = seg[3];
    const reason = () => body?.reason && body.reason.trim().length >= 3;
    if (a === 'accept-not-kept') { if (r.assessed_status !== 'not_kept' || r.not_kept_accepted_at) return bad(409, 'wrong_state'); r.not_kept_accepted_at = new Date().toISOString(); r.status = 'not_kept'; log('accepted "not kept" after review (sample)', r.id); return ok({ id: r.id, status: 'not_kept', accepted: true }); }
    if (a === 'reject-not-kept') { if (!reason()) return bad(400, 'reason_required'); r.assessed_status = 'not_yet_assessed'; r.status = 'not_yet_assessed'; r.assessed_evidence_url = null; log('did not accept "not kept" (sample)', r.id); return ok({ id: r.id, status: 'not_yet_assessed', accepted: false }); }
    if (a === 'accept') { if (r.state !== 'published' || r.approval_basis !== 'owner_decision') return bad(409, 'wrong_state'); r.approval_basis = 'person'; r.reviewer = me.name; log('accepted a promise after review (sample)', r.id); return ok({ id: r.id, state: r.state, reviewed: true }); }
    if (a === 'reject' || a === 'decline') { if (!reason()) return bad(400, 'reason_required'); const was = r.state; r.state = was === 'published' ? 'unpublished' : 'rejected'; r.state_reason = body.reason; r.held_reason = null; log(`${a === 'reject' ? 'rejected' : 'declined'} a promise (sample)`, r.id); return ok({ id: r.id, state: r.state, was, correction_suggested: was === 'published' }); }
    if (a === 'fix') { Object.assign(r, body?.fields ?? {}); if (r.state === 'published' && r.approval_basis === 'owner_decision') r.approval_basis = 'person'; log('fixed a promise (sample)', r.id); return ok({ id: r.id, state: r.state }); }
    if (a === 'approve') { r.state = 'published'; r.approval_basis = 'person'; r.published_at = new Date().toISOString(); r.held_reason = null; log('approved a held promise (sample)', r.id); return ok({ id: r.id, state: r.state }); }
    return bad(404, 'not_found');
  }
  return bad(404, 'not_found');
}
