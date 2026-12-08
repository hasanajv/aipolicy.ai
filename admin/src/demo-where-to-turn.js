// Demo backend for Where to turn (database 9; Monday prompt of 7 Dec 2026, Phase 2 A): SAMPLE DATA ONLY, marked demo.
// Every authority, law, quote and address below is invented for the demo build (names end in "(sample)", addresses are
// on example.org); nothing is fetched, saved or sent, and reloading resets everything. Real routes come from the research
// importer (npm run where-to-turn:import) and /admin/api/where-to-turn.
const V = (o) => Object.entries(o).map(([code, label]) => ({ code, label }));
const F = (name, label, kind, table, extra = {}) => ({ name, label, kind, table, public: true, required: false, help: null, entity: null, vocab: null, filter: false, ...extra });
const day = (d) => { const t = new Date(); t.setDate(t.getDate() - d); return t.toISOString(); };
export const WT_TYPE = V({ data_protection: 'Data protection authority', consumer: 'Consumer protection authority', equality: 'Equality body', sector_regulator: 'Sector regulator', ombudsman: 'Ombudsman', court: 'Court' });
export const WT_FIELDS = [
  F('title', 'Title', 'text', 'common', { required: true }), F('country', 'Country', 'country', 'common', { required: true, filter: true }),
  F('authority_name', 'Authority', 'text', 'specific', { required: true }), F('authority_type', 'Type of authority', 'enum', 'specific', { vocab: WT_TYPE, required: true, filter: true }),
  F('what_it_covers', 'What it covers', 'longtext', 'specific', { required: true }), F('legal_basis_law', 'Law', 'text', 'specific', { required: true }),
  F('legal_basis_quote', 'The law\'s words', 'longtext', 'specific', { required: true }), F('channel', 'How to complain', 'longtext', 'specific', { required: true }),
  F('complaint_page_url', 'Official complaint page', 'url', 'specific'), F('cost', 'Cost', 'longtext', 'specific', { required: true }),
  F('deadline_to_complain', 'Deadline to complain', 'longtext', 'specific', { required: true }), F('date_retrieved', 'Date retrieved', 'date', 'specific', { required: true }),
  F('check_status', 'Independent check', 'enum', 'specific', { public: false, vocab: V({ passed: 'Passed', uncertain: 'Uncertain', failed: 'Failed' }) }),
];
const route = (id, o) => ({ id, dataset: 'where-to-turn', record_type: 'wtt_routes', summary: '', other_countries: [], jurisdiction: null, date_key: o.date_retrieved ?? null, sources: [], events: [], links: [], claims: [],
  source_claims: 0, created_by_kind: 'system', origin: 'research:where-to-turn', review_note: null, editor_notes: null, reviewer: null, next_review_at: null, record_version: 1, updated_at: day(1), created_at: day(1),
  channel: 'Online form (sample)', cost: 'Free of charge (sample)', deadline_to_complain: 'not stated', date_retrieved: '2026-12-05', ...o });
const src = (host) => [{ url: `https://${host}.example.org/complaints`, title: 'How to complain (sample)', publisher: 'Sample authority', source_type: 'authority_page', role: 'establishes_status', ok: true, quote: 'You can complain using our online form (sample).' }];
export const WT_RECORDS = [
  route('WT-0000SA01', { title: 'Sample data protection authority (AT): complaint (sample)', state: 'published', approval_basis: 'owner_decision', published_at: day(1), country: 'AT', authority_name: 'Sample data protection authority (sample)',
    authority_type: 'data_protection', what_it_covers: 'Decisions based solely on automated processing (sample).', legal_basis_law: 'Sample Data Protection Act (sample)', legal_basis_quote: 'Every data subject shall have the right to lodge a complaint (sample).',
    complaint_page_url: 'https://dpa-at.example.org/complaints', check_status: 'passed', sources: src('dpa-at') }),
  route('WT-0000SA02', { title: 'Sample equality body (BE): complaint (sample)', state: 'published', approval_basis: 'owner_decision', published_at: day(1), country: 'BE', authority_name: 'Sample equality body (sample)',
    authority_type: 'equality', what_it_covers: 'Discrimination in employment and services (sample).', legal_basis_law: 'Sample Equal Treatment Act (sample)', legal_basis_quote: 'Any person who considers themselves wronged may report (sample).',
    complaint_page_url: 'https://equality-be.example.org/report', check_status: 'passed', lawyer_needed: 'not stated', sources: src('equality-be') }),
  route('WT-0000SA03', { title: 'Sample ombudsman (DK): complaint (sample)', state: 'candidate', country: 'DK', authority_name: 'Sample ombudsman (sample)', authority_type: 'ombudsman',
    what_it_covers: 'Decisions of public authorities (sample).', legal_basis_law: 'Sample Ombudsman Act (sample)', legal_basis_quote: 'Anyone may complain to the ombudsman (sample).', check_status: 'uncertain',
    held_reason: 'The independent check could not confirm the deadline on the authority\'s page (sample).', sources: src('ombuds-dk') }),
];
const RISK = { 'WT-0000SA03': ['high', 0, ['held', 'check: uncertain']], 'WT-0000SA02': ['medium', 1, ['4 fields "not stated"']], 'WT-0000SA01': ['low', 2, []] };
const queueOf = (r) => (r.state === 'published' && r.approval_basis === 'owner_decision' ? 'awaiting_review' : ['candidate', 'in_review'].includes(r.state) ? (r.held_reason ? 'held' : 'waiting') : null);
const item = (r) => ({ id: r.id, title: r.title, country: r.country, subnational_unit: null, authority_name: r.authority_name, authority_type: r.authority_type, authority_type_label: WT_TYPE.find((t) => t.code === r.authority_type)?.label ?? null,
  state: r.state, queue: queueOf(r), hold_reason: r.held_reason ?? null, check_status: r.check_status, risk: RISK[r.id][0], risk_rank: RISK[r.id][1], risk_reasons: RISK[r.id][2], date_retrieved: r.date_retrieved, published_at: r.published_at ?? null,
  complaint_page_url: r.complaint_page_url ?? null, sources: r.sources.length });
const status = () => {
  const by = {};
  for (const r of WT_RECORDS) if (r.state === 'published') by[r.country] = (by[r.country] ?? 0) + 1;
  const qualifying = Object.entries(by).filter(([, n]) => n >= 2).map(([j]) => j);
  // The bar of owner decision 14 (as api/src/jobs/where-to-turn-live.ts). The sample records cannot meet it; `met` is the REAL
  // on/off state of the public pages, read from the website's switch files when the demo was built, so the demo never
  // says "off" for a feature that is on. sample: true makes the screen say the figures are samples.
  const published = Object.values(by).reduce((a, b) => a + b, 0);
  return { met: typeof __PUBLIC_SWITCHES__ !== 'undefined' && (__PUBLIC_SWITCHES__ ?? []).find((x) => x.key === 'whereToTurn')?.on === true, sample: true, qualifying: Object.entries(by).map(([jurisdiction, routes]) => ({ jurisdiction, routes })), jurisdictions_with_routes: Object.keys(by).length, published,
    sources: new Set(WT_RECORDS.filter((r) => r.state === 'published').map((r) => r.complaint_page_url)).size, threshold: { records: 50, sources: 10, jurisdictions: 5 },
    coverage_target: { jurisdictions: 20, routesEach: 2, met: qualifying.length >= 20, jurisdictions_with_enough_routes: qualifying.length } };
};

export function whereToTurnDemo({ method, seg, body, can, ok, bad, log, me }) {
  if (seg[0] !== 'where-to-turn') return null;
  if (!can('observatories')) return bad(403, 'not_allowed');
  if (method === 'GET' && seg[1] === 'review') {
    const items = WT_RECORDS.filter(queueOf).map(item).sort((a, b) => a.risk_rank - b.risk_rank);
    return ok({ items, counts: { awaiting_review: items.filter((i) => i.queue === 'awaiting_review').length, held: items.filter((i) => i.queue === 'held').length, waiting: items.filter((i) => i.queue === 'waiting').length }, status: status() });
  }
  if (method === 'GET' && seg[1] === 'status') return ok(status());
  if (method === 'GET' && seg[1] === 'review.xlsx') { log('downloaded the Where to turn review list (sample)'); return { ok: true, status: 200, blob: new Blob(['id,authority,queue,risk\r\n', ...WT_RECORDS.filter(queueOf).map((r) => `${r.id},"${r.authority_name}",${queueOf(r)},${RISK[r.id][0]}\r\n`)], { type: 'text/csv' }), name: 'where-to-turn-review-demo.csv' }; }
  if (method === 'POST' && seg[1] === 'records' && seg[2] && seg[3]) {
    const r = WT_RECORDS.find((x) => x.id === seg[2]);
    if (!r) return bad(404, 'not_found');
    const a = seg[3];
    if (a === 'accept') { if (r.state !== 'published' || r.approval_basis !== 'owner_decision') return bad(409, 'not_owner_decision'); r.approval_basis = 'person'; r.reviewer = me.name; log('accepted a route after review (sample)', r.id); return ok({ id: r.id, state: r.state, approval_basis: 'person' }); }
    if (a === 'reject' || a === 'decline') { if (!body?.reason || body.reason.trim().length < 3) return bad(400, 'reason_required'); const was = r.state; r.state = was === 'published' ? 'unpublished' : 'rejected'; r.state_reason = body.reason; r.held_reason = null; log(`${a === 'reject' ? 'rejected' : 'declined'} a route (sample)`, r.id); return ok({ id: r.id, state: r.state, was, correction_suggested: was === 'published' }); }
    if (a === 'fix') { Object.assign(r, body?.fields ?? {}); if (r.state === 'published' && r.approval_basis === 'owner_decision') r.approval_basis = 'person'; log('fixed a route (sample)', r.id); return ok({ id: r.id, state: r.state }); }
    if (a === 'approve') { r.state = 'published'; r.approval_basis = 'person'; r.published_at = new Date().toISOString(); r.held_reason = null; log('approved a held route (sample)', r.id); return ok({ id: r.id, state: r.state }); }
    return bad(404, 'not_found');
  }
  return bad(404, 'not_found');
}
