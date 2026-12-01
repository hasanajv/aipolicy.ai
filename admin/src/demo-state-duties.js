// Demo backend for Law & Standards → Duties on the state (S3; page StateDuties.jsx; API api/src/admin/state-duties.ts):
// SAMPLE DATA ONLY. Duties of the two sample laws of the Provision Matrix demo (titles end in "(demo)"), invented units,
// official places on example.org, delivery records, searches and one government response. Nothing is fetched, saved or
// sent, and reloading resets everything. The codebook is the real one (api/src/modules/datasets/state-duties/codebook.ts);
// the shapes follow the real routes (GET /, /laws/:id, /delivery/queue, /delivery/:id/diff, /search-places, /responses;
// POST /duties/decide, /delivery/decide, /search-places, /import; PUT /duties/:id, /delivery/:id, /search-places/:id,
// /public-api). Real data come from /admin/api/state-duties.
import { STATE_DUTIES_CODEBOOK_VERSION, INCLUSION_RULE, DUTY_TYPES, DEADLINE_KINDS, DELIVERY_STATUSES, EVIDENCE_KINDS, DUTY_CHANGE_KINDS, EVIDENCED_STATUSES } from '../../api/src/modules/datasets/state-duties/codebook.ts';

const DAY = 864e5;
const iso = (d) => new Date(Date.now() - d * DAY).toISOString();
const day = (d) => iso(d).slice(0, 10);
const AI_CHECK = 'aipolicy first release — AI-checked';
const LAWS = [
  { law_id: 'sample-act-a', short_name: 'Sample AI Act A', jurisdiction: 'Sampleland', text_version: 'Sample consolidated text of 27 July 2026 (demo)' },
  { law_id: 'sample-act-b', short_name: 'Sample AI Act B', jurisdiction: 'Demoria', text_version: 'Sample Act No. 5 of 2025 (demo)' },
];
// three member units of Sampleland (each_of_group duties)
const MEMBERS = [['SL-N', 'Region North (demo)'], ['SL-S', 'Region South (demo)'], ['SL-E', 'Region East (demo)']];

// ---------------------------------------------------------------- duties (sample)
const D = (id, law, o) => ({ id, law, text_version: `${law}@${law === 'sample-act-a' ? '2026-amended' : '2025-act'}`, duty_type: 'guidance', addressee_as_written: 'The Sample Office (demo)', addressee_kind: 'single_body', addressee_group: null,
  what: 'Issue guidelines on the practical application of the sample rules.', articles: 'Article 12(1) (sample)', quote: 'The Sample Office shall issue guidelines on the practical application of this Act. (sample)',
  quote_language: 'en', quote_translation: null, translation_status: null, source_url: `https://example.org/${law}/text`, note: null,
  deadline: { kind: 'absolute', on: '2026-02-02', precision: 'day', computed_by_aipolicy: false, rule_text: null, recurrence: null, quote: 'by 2 February 2026 (sample)', articles: 'Article 12(1) (sample)' },
  version: 1, approval_basis: 'first_release_ai_checked', published_on: day(1), state: 'published', review_note: null, recheck: false, recheck_reason: null, quote_check: 'pass', approved_at: iso(1),
  created_by_kind: 'ai_model', addressee_entity_id: null, deadline_anchor_version_id: null, deadline_offset: null, deadline_anchor: null, deadline_on_basis: 'stated_in_document', candidate_versions: [], units: [], ...o });
const duties = [
  D('SD-sample-act-a-001', 'sample-act-a', { duty_type: 'authority_designation', addressee_as_written: 'Each member region', addressee_kind: 'each_of_group', addressee_group: 'member regions',
    what: 'Designate at least one market surveillance authority and make its contact details public.', articles: 'Article 70(2) (sample)',
    quote: 'Each member region shall designate at least one market surveillance authority and shall make publicly available information on how it can be contacted. (sample)',
    deadline: { kind: 'absolute', on: '2025-08-02', precision: 'day', computed_by_aipolicy: false, rule_text: null, recurrence: null, quote: 'by 2 August 2025 (sample)', articles: 'Article 70(2) (sample)' }, recheck: true, recheck_reason: 'A region\'s gazette notice and the government list disagree (sample).' }),
  D('SD-sample-act-a-002', 'sample-act-a', { duty_type: 'guidance' }),
  D('SD-sample-act-a-003', 'sample-act-a', { duty_type: 'report_or_review', addressee_as_written: 'The Sample Commission (demo)', what: 'Report to the parliament on the evaluation of the Act.', articles: 'Article 112(3) (sample)',
    quote: 'By 2 August 2028 and every four years thereafter, the Sample Commission shall submit a report on the evaluation and review of this Act. (sample)',
    deadline: { kind: 'recurring', on: '2028-08-02', precision: 'day', computed_by_aipolicy: false, rule_text: null, recurrence: 'P4Y', quote: 'By 2 August 2028 and every four years thereafter (sample)', articles: 'Article 112(3) (sample)' } }),
  D('SD-sample-act-b-001', 'sample-act-b', { duty_type: 'implementing_rules', addressee_as_written: 'The Minister of Digital Affairs (demo)', what: 'Adopt the enforcement decree that sets the thresholds.', articles: 'Section 31 (sample)',
    quote: 'The Minister shall prescribe by decree the thresholds referred to in Section 12 within six months after this Act enters into force. (sample)',
    deadline: { kind: 'relative', on: '2026-03-01', precision: 'day', computed_by_aipolicy: true, rule_text: 'six months after entry into force (1 September 2025)', recurrence: null, quote: 'within six months after this Act enters into force (sample)', articles: 'Section 31 (sample)' } }),
  D('SD-sample-act-b-002', 'sample-act-b', { duty_type: 'sandbox_or_facility', addressee_as_written: 'The Sample Innovation Agency (demo)', what: 'Open a regulatory sandbox for AI systems.', articles: 'Section 19 (sample)',
    quote: 'The Agency shall establish a regulatory sandbox for artificial intelligence systems. (sample)', deadline: { kind: 'none_stated', on: null, precision: null, computed_by_aipolicy: false, rule_text: null, recurrence: null, quote: null, articles: null },
    state: 'candidate', approval_basis: null, published_on: null, approved_at: null, review_note: 'Independent check: deadline not confirmed; waits for a person (sample).' }),
];

// ---------------------------------------------------------------- units and delivery records (sample)
let did = 100;
const SRC = (o) => ({ url: 'https://example.org/gazette/notice-17', title: 'Official notice (sample)', publisher: 'Sample Gazette (demo)', kind: 'official_gazette', quote: 'The authority named below is designated under Article 70 of the Act. (sample)', language: 'en', translation: null, page_dated: null, retrieved_at: iso(1), ...o });
const U = (duty, code, name, o) => ({ delivery_id: String(++did), unit_code: code, unit_name: name, tracked: true, period: 'once', due_on: duty.deadline.on, due_on_precision: duty.deadline.on ? 'day' : null,
  deadline_passed: !!duty.deadline.on && duty.deadline.on < day(0), status: 'not_assessed', delivered_on: null, delivered_on_precision: null, date_not_established: false, date_note: null, evidence: null, part_note: null,
  as_of: day(1), possibly_outdated: false, places_searched: [], state: duty.state === 'published' ? 'published' : 'candidate', origin: 'ai_research', approval_basis: duty.state === 'published' ? 'first_release_ai_checked' : null,
  review_note: null, version: 1, candidate_versions: [], duty_id: duty.id, ...o });
const byId = Object.fromEntries(duties.map((d) => [d.id, d]));
byId['SD-sample-act-a-001'].units = [
  U(byId['SD-sample-act-a-001'], 'SL-N', MEMBERS[0][1], { status: 'done', delivered_on: '2025-07-15', delivered_on_precision: 'day', evidence: SRC() }),
  U(byId['SD-sample-act-a-001'], 'SL-S', MEMBERS[1][1], { status: 'done_after_deadline', delivered_on: '2025-10-03', delivered_on_precision: 'day', evidence: SRC({ url: 'https://example.org/south/gazette/2025-41' }) }),
  U(byId['SD-sample-act-a-001'], 'SL-E', MEMBERS[2][1], { status: 'no_official_notice_found', places_searched: [{ id: 'P-SL-E-GAZ', name: 'Region East gazette (demo)', required: true, result: 'nothing_found', searched_on: day(1) }] }),
];
byId['SD-sample-act-a-002'].units = [U(byId['SD-sample-act-a-002'], 'self', 'The Sample Office (demo)', { status: 'partly', part_note: 'Guidelines on the definition were issued; those on prohibited practices were not (sample).', delivered_on: '2026-02-04', evidence: SRC({ kind: 'government_site', url: 'https://example.org/office/guidelines', publisher: 'The Sample Office (demo)' }) })];
byId['SD-sample-act-a-003'].units = [U(byId['SD-sample-act-a-003'], 'self', 'The Sample Commission (demo)', { status: 'not_yet_due', period: '2028-08-02' })];
byId['SD-sample-act-b-001'].units = [U(byId['SD-sample-act-b-001'], 'self', 'The Minister of Digital Affairs (demo)', { status: 'done', delivered_on: null, date_not_established: true, evidence: SRC({ kind: 'government_site', url: 'https://example.org/demoria/decree-2026-4', publisher: 'Ministry of Digital Affairs (demo)', quote: 'Enforcement Decree of the Sample AI Act B (sample).' }) })];
byId['SD-sample-act-b-002'].units = [U(byId['SD-sample-act-b-002'], 'self', 'The Sample Innovation Agency (demo)', { status: 'not_assessed', state: 'candidate' })];
const units = () => duties.flatMap((d) => d.units.map((u) => ({ ...u, duty: d })));
const unitOf = (id) => units().find((u) => u.delivery_id === String(id));

// pending changes of the last monthly check (run 4): a lead, two renewals, one blocked place and one other change
let vseq = 500;
const queueRows = { leads: [], renewals: [], blocked: [], changes: [] };
const ctx = (u) => ({ delivery_id: u.delivery_id, duty_id: u.duty.id, unit_code: u.unit_code, period: u.period, status: u.status, as_of: u.as_of, due_on: u.due_on, unit_name: u.unit_name, what: u.duty.what, articles: u.duty.articles, law_id: u.duty.law, law_name: LAWS.find((l) => l.law_id === u.duty.law).short_name });
{
  const east = unitOf(byId['SD-sample-act-a-001'].units[2].delivery_id);
  queueRows.leads.push({ search_id: '901', run_id: 4, searched_on: day(0), passage: 'Notice No. 12: designation of the market surveillance authority of Region East under Article 70 (sample)', terms: ['Article 70'], place_id: 'P-SL-E-GAZ', place_name: 'Region East gazette (demo)', place_url: 'https://example.org/east/gazette', ...ctx(east) });
  for (const u of [byId['SD-sample-act-a-001'].units[0], byId['SD-sample-act-a-002'].units[0]]) { const cand = { id: String(++vseq), change_kind: 'as_of_renewal', state: 'candidate', status: u.status, as_of: day(0), run_id: 4 }; u.candidate_versions.push(cand); queueRows.renewals.push({ version_id: cand.id, run_id: 4, change_kind: 'as_of_renewal', new_as_of: day(0), ...ctx(unitOf(u.delivery_id)) }); }
  const south = byId['SD-sample-act-a-001'].units[1];
  queueRows.blocked.push({ search_id: '902', run_id: 4, searched_on: day(0), http_status: 503, place_id: 'P-SL-S-GAZ', place_name: 'Region South gazette (demo)', place_url: 'https://example.org/south/gazette', ...ctx(unitOf(south.delivery_id)) });
  const sb = byId['SD-sample-act-b-002'].units[0];
  const cand = { id: String(++vseq), change_kind: 'first_record', state: 'candidate', status: 'not_assessed', as_of: day(1), origin: 'ai_research' };
  sb.candidate_versions.push(cand); queueRows.changes.push({ version_id: cand.id, run_id: null, change_kind: 'first_record', new_status: 'not_assessed', new_as_of: day(1), origin: 'ai_research', ...ctx(unitOf(sb.delivery_id)) });
}

// ---------------------------------------------------------------- search places and responses (sample)
const P = (id, jurisdiction, unit_code, name, o) => ({ id, jurisdiction, unit_code, duty_ids: null, body: name.replace(/ gazette.*$/, ' (demo)'), name, url: `https://example.org/${id.toLowerCase()}`, kind: 'official_gazette', language: 'en',
  search_terms: ['Article 70', 'market surveillance'], required: true, src_source_id: null, active: true, retired_at: null, note: null, created_at: iso(3), updated_at: iso(3),
  last_search: { searched_on: day(0), result: 'nothing_found', http_status: 200 }, searches: 3, source_name: null, ...o });
const places = [
  P('P-SL-N-GAZ', 'Sampleland', 'SL-N', 'Region North gazette (demo)', { duty_ids: ['SD-sample-act-a-001'] }),
  P('P-SL-S-GAZ', 'Sampleland', 'SL-S', 'Region South gazette (demo)', { duty_ids: ['SD-sample-act-a-001'], last_search: { searched_on: day(0), result: 'unreachable', http_status: 503 } }),
  P('P-SL-E-GAZ', 'Sampleland', 'SL-E', 'Region East gazette (demo)', { duty_ids: ['SD-sample-act-a-001'], last_search: { searched_on: day(0), result: 'possible_notice', http_status: 200 } }),
  P('P-SL-RF', 'Sampleland', 'each', 'Sampleland list of designated authorities (demo)', { kind: 'government_site', required: false, search_terms: ['authority'] }),
  P('P-DM-GOV', 'Demoria', 'self', 'Demoria official legislation portal (demo)', { kind: 'government_site', search_terms: ['Enforcement Decree', 'Sample AI Act B'], source_name: 'Sample legislation portal (sample)' }),
  P('P-DM-OLD', 'Demoria', 'self', 'Former ministry news page (demo)', { kind: 'government_site', required: false, active: false, retired_at: iso(10), note: 'Retired: the page moved (sample).' }),
];
const responses = [{ id: 'CR-DEMO-0007', kind: 'organisation_response', subject_type: 'sd_delivery', subject_id: byId['SD-sample-act-a-001'].units[2].delivery_id, subject_title: 'SD-sample-act-a-001 · Region East (demo)',
  organisation: 'Region East Ministry of Economy (demo)', source_url: 'https://example.org/east/gazette/notice-12', status: 'received', created_at: iso(1), consent_publish: false }];

const state = { public_api: true, switched_by: 'data release 2026-12-01 (sample)', switched_at: iso(1) };

// ---------------------------------------------------------------- the routes
const lawSummary = () => LAWS.map((l) => { const ds = duties.filter((d) => d.law === l.law_id); const k = (s) => ds.filter((d) => d.state === s).length;
  return { law_id: l.law_id, first_release_open: true, short_name: l.short_name, jurisdiction: l.jurisdiction, duties: ds.length, published: k('published'), candidates: k('candidate'), rejected: k('rejected'),
    versions_waiting: ds.reduce((a, d) => a + d.candidate_versions.length, 0), delivery_candidates: ds.flatMap((d) => d.units).filter((u) => u.state === 'candidate').length }; });
const deliveryCounts = () => units().reduce((a, u) => { const k = `${u.state}.${u.status}`; a[k] = (a[k] ?? 0) + 1; return a; }, {});
const now = () => new Date().toISOString();

export function stateDutiesDemo({ method, seg, body, me, ok, bad, can }) {
  if (seg[0] !== 'state-duties') return null;
  if (!can('hub')) return bad(403, 'not_allowed');
  const r = seg.slice(1);
  if (method === 'GET' && !r.length) {
    return ok({ laws: lawSummary(), delivery: deliveryCounts(), queue: { leads: queueRows.leads.length, renewals: queueRows.renewals.length, blocked: queueRows.blocked.length }, public_api: state.public_api,
      switched_by: state.switched_by, switched_at: state.switched_at,
      campaigns: [{ id: 1, kind: 'first_release', checker: 'ai:independent-check (sample)', checked_at: iso(1), source_file: 'data/state-duties/release-1/independent-check/verdicts.json#duties', verdicts: 30, decided: 29, confirmed: 28, precision: '0.9655' },
        { id: 2, kind: 'first_release', checker: 'ai:independent-check (sample)', checked_at: iso(1), source_file: 'data/state-duties/release-1/independent-check/verdicts.json#delivery', verdicts: 21, decided: 21, confirmed: 20, precision: '0.9524' }],
      person_review_list: units().filter((u) => u.duty.recheck || u.status === 'no_official_notice_found').map((u) => ({ id: u.delivery_id, duty_id: u.duty.id, unit_code: u.unit_code, status: u.status, state: u.state })),
      codebook: { version: STATE_DUTIES_CODEBOOK_VERSION, inclusion_rule: INCLUSION_RULE, duty_types: DUTY_TYPES, deadline_kinds: DEADLINE_KINDS, statuses: DELIVERY_STATUSES, evidence_kinds: EVIDENCE_KINDS, change_kinds: DUTY_CHANGE_KINDS },
      can: { review: true, import: me.role === 'admin', switch: (me.superAdmin === true || me.accountRole === 'super_admin') }, demo: true });
  }
  if (method === 'GET' && r[0] === 'laws') {
    const l = LAWS.find((x) => x.law_id === decodeURIComponent(r[1] ?? ''));
    if (!l) return bad(404, 'not_found');
    return ok({ law: { ...l, first_release_open: true, first_release_closed_at: null, first_release_closed_by: null, note: 'Sample law of the demo build.', created_at: iso(3) }, duties: duties.filter((d) => d.law === l.law_id) });
  }
  if (method === 'POST' && r[0] === 'duties' && r[1] === 'decide') {
    const done = [], refused = [];
    if (body?.version_ids) {
      for (const v of body.version_ids) { const d = duties.find((x) => x.candidate_versions.some((c) => c.id === String(v))); if (!d) { refused.push({ id: v, reason: 'not a candidate version' }); continue; }
        d.candidate_versions = d.candidate_versions.filter((c) => c.id !== String(v)); if (body.decision === 'publish') d.version += 1; done.push(String(v)); }
      return ok(body.decision === 'publish' ? { published: done, refused } : { done, refused });
    }
    for (const id of body?.ids ?? []) {
      const d = duties.find((x) => x.id === id);
      if (!d) { refused.push({ id, reason: 'no such duty' }); continue; }
      if (body.decision === 'approve') { if (d.state !== 'candidate') { refused.push({ id, reason: `the duty is ${d.state}; only a candidate is approved` }); continue; }
        Object.assign(d, { state: 'published', approval_basis: 'person_review', approved_at: now(), published_on: day(0) }); }
      else if (body.decision === 'reject') { if (!(body.reason ?? '').trim()) { refused.push({ id, reason: 'a rejection gives its reason' }); continue; } Object.assign(d, { state: 'rejected', review_note: body.reason.trim() }); }
      else if (body.decision === 'unpublish') { if (d.state !== 'published') { refused.push({ id, reason: 'only a published duty is unpublished' }); continue; } Object.assign(d, { state: 'unpublished', review_note: body.reason }); }
      done.push(id);
    }
    return ok({ done, refused });
  }
  if (method === 'PUT' && r[0] === 'duties' && r[1]) {
    const d = duties.find((x) => x.id === decodeURIComponent(r[1]));
    if (!d) return bad(404, 'not_found');
    const patch = body?.patch ?? {};
    if (d.state === 'candidate') { Object.assign(d, Object.fromEntries(Object.entries(patch).filter(([k]) => !k.startsWith('deadline_')))); if (patch.deadline_on !== undefined) d.deadline = { ...d.deadline, on: patch.deadline_on }; return ok({ id: d.id, version: d.version, version_id: null }); }
    if (body?.kind === 'correction' && !(body.reason ?? '').trim()) return bad(400, 'invalid', { message: 'A correction gives its public reason.' });
    const v = { id: String(++vseq), version_no: d.version + 1, change_kind: body?.kind ?? 'correction', change_reason: body?.reason ?? null, state: 'candidate' };
    d.candidate_versions.push(v);
    return ok({ id: d.id, version: d.version, version_id: v.id });
  }
  if (method === 'GET' && r[0] === 'delivery' && r[1] === 'queue') return ok({ runs: [4, null], ...queueRows, note: 'Leads: open the page and read the official source before setting any status. Renewals only move the "as of" date: approve them together after reading a sample. Blocked: a required place could not be read; the old "as of" date stays.' });
  if (method === 'GET' && r[0] === 'delivery' && r[2] === 'diff') {
    const u = unitOf(r[1]);
    if (!u) return bad(404, 'not_found');
    const rec = { id: Number(u.delivery_id), duty_id: u.duty.id, unit_code: u.unit_code, period: u.period, due_on: u.due_on, status: u.status, delivered_on: u.delivered_on, delivered_on_not_established: u.date_not_established, delivered_on_note: u.date_note,
      evidence_url: u.evidence?.url ?? null, evidence_title: u.evidence?.title ?? null, evidence_quote: u.evidence?.quote ?? null, evidence_kind: u.evidence?.kind ?? null, part_note: u.part_note, as_of: u.as_of, state: u.state,
      approval_basis: u.approval_basis, approved_by_name: u.state === 'published' ? AI_CHECK : null };
    const published = u.state === 'published' ? { ...rec, version_no: 1, change_kind: 'first_record', superseded_at: null } : null;
    const lead = queueRows.leads.find((x) => x.delivery_id === u.delivery_id);
    const candidates = u.candidate_versions.map((c, i) => ({ ...rec, version_no: 2 + i, change_kind: c.change_kind, state: 'candidate', as_of: c.as_of, status: c.status }))
      .concat(lead ? [{ ...rec, version_no: 2, change_kind: 'status_change', state: 'candidate', status: 'done', as_of: day(0), evidence_url: lead.place_url, evidence_quote: lead.passage, delivered_on: '2026-11-20' }] : []);
    const cand = candidates.at(-1);
    const F = ['status', 'due_on', 'delivered_on', 'delivered_on_not_established', 'delivered_on_note', 'evidence_url', 'evidence_title', 'evidence_quote', 'evidence_kind', 'part_note', 'as_of'];
    const changed = cand ? F.filter((k) => JSON.stringify((published ?? rec)[k] ?? null) !== JSON.stringify(cand[k] ?? null)) : [];
    const pl = (d, result) => places.filter((p) => (p.duty_ids ?? []).includes(u.duty.id) && (u.unit_code === 'self' || p.unit_code === u.unit_code)).map((p) => ({ place_id: p.id, name: p.name, url: p.url, required: p.required, searched_on: d, result: result ?? p.last_search?.result ?? 'nothing_found', http_status: 200, hit_passage: null }));
    return ok({ record: rec, published, candidates, changed, places_then: pl(u.as_of, 'nothing_found'), places_now: cand ? pl(cand.as_of) : [] });
  }
  if (method === 'PUT' && r[0] === 'delivery' && r[1]) {
    const u = unitOf(r[1]);
    if (!u) return bad(404, 'not_found');
    if (!DELIVERY_STATUSES.some((s) => s.key === body?.status)) return bad(400, 'invalid', { message: 'status is one of the codebook statuses' });
    if (EVIDENCED_STATUSES.includes(body.status) && (!body.evidence?.evidence_url || !body.evidence?.evidence_quote)) return bad(400, 'invalid', { message: 'This status needs the official address and its words (evidence rule).' });
    if (body.status === 'no_official_notice_found') return bad(400, 'invalid', { message: 'The database refused it: "no official notice found" needs every required place of the unit read with nothing found on the "as of" day.' });
    const target = duties.find((d) => d.id === u.duty.id).units.find((x) => x.delivery_id === u.delivery_id);
    if (target.state === 'candidate') { Object.assign(target, { status: body.status, as_of: body.as_of ?? target.as_of, part_note: body.part_note ?? null }); return ok({ id: target.delivery_id, version_id: null }); }
    const v = { id: String(++vseq), change_kind: body.kind ?? 'status_change', state: 'candidate', status: body.status, as_of: body.as_of ?? day(0), origin: body.origin ?? 'person' };
    target.candidate_versions.push(v);
    queueRows.changes.push({ version_id: v.id, run_id: null, change_kind: v.change_kind, new_status: v.status, new_as_of: v.as_of, origin: v.origin, ...ctx(unitOf(target.delivery_id)) });
    return ok({ id: target.delivery_id, version_id: v.id });
  }
  if (method === 'POST' && r[0] === 'delivery' && r[1] === 'decide') {
    const done = [], refused = [];
    if (body?.search_ids) {
      if ((body.reason ?? '').trim().length < 10) return bad(400, 'invalid', { message: 'Give the reason.' });
      for (const s of body.search_ids) { const i = queueRows.leads.findIndex((x) => x.search_id === String(s)); if (i < 0) refused.push({ id: s, reason: 'not a lead' }); else { queueRows.leads.splice(i, 1); done.push(String(s)); } }
      return ok({ done, refused });
    }
    if (body?.version_ids) {
      for (const v of body.version_ids) {
        const u = units().find((x) => x.candidate_versions.some((c) => c.id === String(v)));
        if (!u) { refused.push({ id: v, reason: 'not a candidate version' }); continue; }
        const target = duties.find((d) => d.id === u.duty.id).units.find((x) => x.delivery_id === u.delivery_id);
        const c = target.candidate_versions.find((x) => x.id === String(v));
        target.candidate_versions = target.candidate_versions.filter((x) => x.id !== String(v));
        if (body.decision === 'publish') { Object.assign(target, { status: c.status, as_of: c.as_of, version: target.version + 1 }); if (u.duty.state === 'published') target.state = 'published'; }
        for (const k of ['renewals', 'changes']) queueRows[k] = queueRows[k].filter((x) => x.version_id !== String(v));
        done.push(String(v));
      }
      return ok(body.decision === 'publish' ? { published: done, refused } : { done, refused });
    }
    for (const id of body?.ids ?? []) {
      const u = unitOf(id);
      const target = u && duties.find((d) => d.id === u.duty.id).units.find((x) => x.delivery_id === u.delivery_id);
      if (!target || target.state !== 'candidate') { refused.push({ id, reason: 'only a candidate record is approved' }); continue; }
      if (u.duty.state !== 'published') { refused.push({ id, reason: `its duty ${u.duty.id} is not published` }); continue; }
      Object.assign(target, { state: 'published', approval_basis: 'person_review' }); done.push(String(id));
    }
    return ok({ done, refused });
  }
  if (method === 'GET' && r[0] === 'search-places') return ok({ places });
  if (method === 'POST' && r[0] === 'search-places') {
    if (!/^P-[A-Z0-9-]{2,40}$/.test(body?.id ?? '') || !body?.url || !body?.name) return bad(400, 'invalid', { message: 'id (P-…), name and url are required.' });
    if (places.some((p) => p.id === body.id)) return bad(400, 'invalid', { message: 'A place with this id exists.' });
    places.push(P(body.id, body.jurisdiction || '—', body.unit_code || 'self', body.name, { url: body.url, kind: body.kind, language: body.language ?? null, search_terms: body.search_terms ?? [], required: body.required !== false, last_search: null, searches: 0 }));
    return ok({ place: places.at(-1) });
  }
  if (method === 'PUT' && r[0] === 'search-places' && r[1]) {
    const p = places.find((x) => x.id === decodeURIComponent(r[1]));
    if (!p) return bad(404, 'not_found');
    if (body?.active === false) Object.assign(p, { active: false, retired_at: now(), note: body.reason ?? p.note });
    return ok({ place: p });
  }
  if (method === 'GET' && r[0] === 'responses') return ok({ responses, rule: 'A response is a lead. Read the official source it names; set a status only with that source, its words and its date (Delivery → set status). Decide the request itself in Review → Corrections.' });
  if (method === 'POST' && r[0] === 'import') return me.role === 'admin' ? ok({ duties: { duties_added: 0, duties_unchanged: duties.length }, delivery: { added: 0, unchanged: units().length }, demo: true }) : bad(403, 'forbidden', { message: 'Administrators only' });
  if (method === 'PUT' && r[0] === 'public-api') {
    if (!(me.superAdmin || me.accountRole === 'super_admin')) return bad(403, 'forbidden', { message: 'Super Administrator only' });
    state.public_api = body?.on === true; state.switched_by = me.name; state.switched_at = now();
    return ok({ public_api: state.public_api, note: state.public_api ? 'Public API on (demo). The site shows the pages once its switch file is rebuilt.' : 'Public API off (demo). Every public route answers "not published".' });
  }
  return bad(404, 'not_found');
}
