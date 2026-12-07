// Demo backend for the Public AI Procurement Database (database 10; Monday prompt of 7 Dec 2026, Phase 2 C): SAMPLE DATA
// ONLY, marked demo. Every buyer, supplier, notice and quote below is invented for the demo build (names end in "(sample)",
// addresses are on example.org); nothing is fetched, saved or sent, and reloading resets everything. Real records come
// from the research importer (npm run public-procurement:import) and /admin/api/public-procurement.
// "Bought but not registered" leads are shown here exactly as in the real panel: admin only, never a public finding.
const V = (o) => Object.entries(o).map(([code, label]) => ({ code, label }));
const F = (name, label, kind, table, extra = {}) => ({ name, label, kind, table, public: true, required: false, help: null, entity: null, vocab: null, filter: false, ...extra });
const day = (d) => { const t = new Date(); t.setDate(t.getDate() - d); return t.toISOString(); };
export const PP_KIND = V({ award: 'Contract award', tender: 'Tender' });
export const PP_PORTAL = V({ ted: 'Tenders Electronic Daily (EU)', sam_gov: 'SAM.gov (US federal)', usaspending: 'USAspending (US federal)', contracts_finder: 'Contracts Finder (UK)', find_a_tender: 'Find a Tender (UK)', other_official: 'Other official portal' });
export const PP_FIELDS = [
  F('title', 'Title', 'text', 'common', { required: true }), F('country', 'Country of the buyer', 'country', 'common', { required: true, filter: true }),
  F('notice_kind', 'Kind of notice', 'enum', 'specific', { vocab: PP_KIND, required: true, filter: true }), F('portal', 'Portal', 'enum', 'specific', { vocab: PP_PORTAL, required: true, filter: true }),
  F('buyer_name', 'Buyer', 'text', 'specific', { required: true }), F('suppliers', 'Supplier(s)', 'list', 'specific'),
  F('purpose_quote', 'Purpose (quoted from the notice)', 'longtext', 'specific', { required: true }), F('purpose_summary', 'Plain summary (ours)', 'longtext', 'specific'),
  F('value_amount', 'Value', 'number', 'specific'), F('value_currency', 'Currency', 'currency', 'specific'), F('notice_date', 'Notice date', 'date', 'specific', { required: true }),
  F('notice_id', 'Official notice id', 'text', 'specific', { required: true }), F('notice_url', 'Official notice', 'url', 'specific', { required: true }),
  F('why_ai_quote', 'Why it counts as AI (the notice\'s words)', 'longtext', 'specific', { required: true }), F('register_entry_id', 'Global Algorithm Register entry', 'text', 'specific'),
  F('register_status', 'Register check', 'enum', 'specific', { public: false, vocab: V({ linked: 'Linked', not_found: 'Not found (lead, never published)', not_checked: 'Not checked' }) }),
  F('check_status', 'Independent check', 'enum', 'specific', { public: false, vocab: V({ passed: 'Passed', uncertain: 'Uncertain', failed: 'Failed' }) }),
];
const rec = (id, o) => ({ id, dataset: 'public-procurement', record_type: 'ppr_contracts', summary: '', other_countries: [], jurisdiction: null, date_key: o.notice_date ?? null, sources: [], events: [], links: [], claims: [],
  source_claims: 0, created_by_kind: 'system', origin: 'research:public-procurement', review_note: null, editor_notes: null, reviewer: null, next_review_at: null, record_version: 1, updated_at: day(1), created_at: day(1),
  value_currency: 'GBP', procedure_type: 'Open procedure (sample)', search_rules_version: 'UK-1', date_retrieved: '2026-12-07', ...o });
const src = (n) => [{ url: `https://notices.example.org/sample-${n}`, title: 'Official notice (sample)', publisher: 'Contracts Finder (UK)', source_type: 'official_notice', role: 'establishes_status', ok: true, quote: 'uses machine learning to sort incoming cases (sample)' }];
export const PP_RECORDS = [
  rec('PP-0000SA01', { title: 'AI casework triage tool (sample)', state: 'published', approval_basis: 'owner_decision', published_at: day(1), country: 'GB', notice_kind: 'award', portal: 'contracts_finder',
    buyer_name: 'Sample borough council (sample)', suppliers: ['Sample Analytics Ltd (sample)'], purpose_quote: 'Supply of a casework triage tool that uses machine learning to sort incoming cases (sample).',
    purpose_summary: 'A council buys software that sorts cases (sample).', value_amount: 180000, notice_date: '2025-05-12', notice_id: 'SAMPLE-CF-001', notice_url: 'https://notices.example.org/sample-1',
    why_ai_quote: 'uses machine learning to sort incoming cases (sample)', register_status: 'not_found', check_status: 'passed', sources: src(1) }),
  rec('PP-0000SA02', { title: 'Chatbot for citizen enquiries (sample)', state: 'published', approval_basis: 'owner_decision', published_at: day(2), country: 'GB', notice_kind: 'award', portal: 'find_a_tender',
    buyer_name: 'Sample national agency (sample)', suppliers: ['Sample Conversational plc (sample)'], purpose_quote: 'Provision of a generative AI chatbot answering citizen enquiries (sample).',
    value_amount: null, notice_date: '2024-11-03', notice_id: 'SAMPLE-FTS-002', notice_url: 'https://notices.example.org/sample-2', why_ai_quote: 'generative AI chatbot (sample)',
    register_status: 'linked', register_entry_id: 'AR-SAMPLE0001', check_status: 'passed', sources: src(2) }),
  rec('PP-0000SA03', { title: 'Data platform with possible AI features (sample)', state: 'candidate', country: 'GB', notice_kind: 'tender', portal: 'contracts_finder',
    buyer_name: 'Sample health trust (sample)', suppliers: [], purpose_quote: 'A data platform; AI features may be added later (sample).', value_amount: 2500000, notice_date: '2026-02-10',
    notice_id: 'SAMPLE-CF-003', notice_url: 'https://notices.example.org/sample-3', why_ai_quote: 'AI features may be added later (sample)', register_status: 'not_checked', check_status: 'uncertain',
    held_reason: 'Borderline: AI only as a possible future feature (sample).', sources: src(3) }),
];
const RISK = { 'PP-0000SA03': ['high', 0, ['held', 'check: uncertain']], 'PP-0000SA02': ['medium', 1, ['no value stated']], 'PP-0000SA01': ['low', 2, []] };
const label = (list, code) => list.find((t) => t.code === code)?.label ?? null;
const queueOf = (r) => (r.state === 'published' && r.approval_basis === 'owner_decision' ? 'awaiting_review' : ['candidate', 'in_review'].includes(r.state) ? (r.held_reason ? 'held' : 'waiting') : null);
const item = (r) => ({ id: r.id, title: r.title, country: r.country, buyer_name: r.buyer_name, notice_kind: r.notice_kind, notice_kind_label: label(PP_KIND, r.notice_kind), portal_label: label(PP_PORTAL, r.portal),
  notice_id: r.notice_id, notice_url: r.notice_url, state: r.state, queue: queueOf(r), hold_reason: r.held_reason ?? null, check_status: r.check_status, risk: RISK[r.id]?.[0] ?? 'low', risk_rank: RISK[r.id]?.[1] ?? 2,
  risk_reasons: RISK[r.id]?.[2] ?? [], notice_date: r.notice_date, published_at: r.published_at ?? null, register_status: r.register_status, sources: r.sources.length });
const RULES = [
  { version: 'EU-1', jurisdiction: 'EU', written_on: '2026-12-07', replaces: null, change_reason: null, document: 'docs/PROCUREMENT.md §3' },
  { version: 'UK-1', jurisdiction: 'UK', written_on: '2026-12-07', replaces: null, change_reason: null, document: 'docs/PROCUREMENT.md §3' },
  { version: 'UK-2', jurisdiction: 'UK', written_on: '2026-12-07', replaces: 'UK-1', change_reason: 'Clarifications written during the first UK search (sample of the rule-change log).', document: 'docs/PROCUREMENT.md §3' },
  { version: 'US-1', jurisdiction: 'US', written_on: '2026-12-07', replaces: null, change_reason: null, document: 'docs/PROCUREMENT.md §3' },
];
const COVERAGE = [
  { id: 1, jurisdiction: 'UK', portal: 'contracts_finder', notice_kind: 'award', period_from: '2024-01-01', period_to: '2026-12-07', rules_version: 'UK-1', searched_on: '2026-12-07', complete: true, candidates: 40, records: 2, excluded: 38, note: 'sample run' },
];
const PORTALS = { EU: ['ted'], US: ['sam_gov', 'usaspending'], UK: ['contracts_finder', 'find_a_tender'] };
const status = () => {
  const jurisdictions = Object.entries(PORTALS).map(([j, ps]) => {
    const missing = ps.flatMap((p) => ['award', 'tender'].map((k) => `${p}/${k}`)).filter((pk) => !COVERAGE.some((c) => c.jurisdiction === j && c.complete && `${c.portal}/${c.notice_kind}` === pk));
    const published = PP_RECORDS.filter((r) => r.state === 'published' && j === 'UK').length;
    return { jurisdiction: j, complete: !missing.length, missing_runs: missing, rules_version: `${j}-1`, rules_published: true, published, unchecked: 0, met: false };
  });
  return { met: false, qualifying: [], jurisdictions, published: PP_RECORDS.filter((r) => r.state === 'published').length, period: { from: '2024-01-01', to: '2026-12-31' } };
};
const leads = () => PP_RECORDS.filter((r) => r.register_status === 'not_found' && !['rejected', 'archived'].includes(r.state)).map((r) => ({ id: r.id, title: r.title, country: r.country, state: r.state,
  buyer_name: r.buyer_name, suppliers: r.suppliers, notice_id: r.notice_id, notice_url: r.notice_url, notice_date: r.notice_date, register_note: 'Searched the Register by buyer and supplier (sample).', why_ai_quote: r.why_ai_quote }));

export function publicProcurementDemo({ method, seg, body, can, ok, bad, log, me }) {
  if (seg[0] !== 'public-procurement') return null;
  if (!can('observatories')) return bad(403, 'not_allowed');
  if (method === 'GET' && seg[1] === 'review') {
    const items = PP_RECORDS.filter(queueOf).map(item).sort((a, b) => a.risk_rank - b.risk_rank);
    return ok({ items, counts: { awaiting_review: items.filter((i) => i.queue === 'awaiting_review').length, held: items.filter((i) => i.queue === 'held').length, waiting: items.filter((i) => i.queue === 'waiting').length }, leads: leads().length, status: status() });
  }
  if (method === 'GET' && seg[1] === 'leads') return ok({ items: leads(), note: 'Bought but not registered: leads for review only. Never published as a finding. (sample data)' });
  if (method === 'GET' && seg[1] === 'status') return ok(status());
  if (method === 'GET' && seg[1] === 'rules') return ok({ items: RULES });
  if (method === 'GET' && seg[1] === 'coverage') return ok({ items: COVERAGE, portals: PORTALS });
  if (method === 'POST' && seg[1] === 'rules') {
    if (!body?.version || RULES.some((r) => r.version === body.version)) return bad(409, 'version_exists');
    if (body.replaces && !body.change_reason) return bad(400, 'change_reason_required');
    RULES.push({ ...body }); log('recorded a new search-rules version (sample)', body.version); return ok({ ok: true, version: body.version });
  }
  if (method === 'POST' && seg[1] === 'coverage') { COVERAGE.push({ id: COVERAGE.length + 1, ...body }); log('recorded a search run (sample)'); return ok({ ok: true, id: COVERAGE.length }); }
  if (method === 'GET' && seg[1] === 'review.xlsx') { log('downloaded the procurement review list (sample)'); return { ok: true, status: 200, blob: new Blob(['id,buyer,queue,risk\r\n', ...PP_RECORDS.filter(queueOf).map((r) => `${r.id},"${r.buyer_name}",${queueOf(r)},${RISK[r.id][0]}\r\n`)], { type: 'text/csv' }), name: 'public-procurement-review-demo.csv' }; }
  if (method === 'POST' && seg[1] === 'records' && seg[2] && seg[3]) {
    const r = PP_RECORDS.find((x) => x.id === seg[2]);
    if (!r) return bad(404, 'not_found');
    const a = seg[3];
    if (a === 'accept') { if (r.state !== 'published' || r.approval_basis !== 'owner_decision') return bad(409, 'not_owner_decision'); r.approval_basis = 'person'; r.reviewer = me.name; log('accepted a contract after review (sample)', r.id); return ok({ id: r.id, state: r.state, approval_basis: 'person' }); }
    if (a === 'reject' || a === 'decline') { if (!body?.reason || body.reason.trim().length < 3) return bad(400, 'reason_required'); const was = r.state; r.state = was === 'published' ? 'unpublished' : 'rejected'; r.state_reason = body.reason; r.held_reason = null; log(`${a === 'reject' ? 'rejected' : 'declined'} a contract (sample)`, r.id); return ok({ id: r.id, state: r.state, was, correction_suggested: was === 'published' }); }
    if (a === 'fix') { Object.assign(r, body?.fields ?? {}); if (r.state === 'published' && r.approval_basis === 'owner_decision') r.approval_basis = 'person'; log('fixed a contract (sample)', r.id); return ok({ id: r.id, state: r.state }); }
    if (a === 'approve') { r.state = 'published'; r.approval_basis = 'person'; r.published_at = new Date().toISOString(); r.held_reason = null; log('approved a held contract (sample)', r.id); return ok({ id: r.id, state: r.state }); }
    if (a === 'register') { r.register_entry_id = body?.register_entry_id ?? null; r.register_status = r.register_entry_id ? 'linked' : body?.register_status ?? 'not_checked'; log('recorded the Register check (sample)', r.id); return ok({ id: r.id, register_entry_id: r.register_entry_id, register_status: r.register_status }); }
    return bad(404, 'not_found');
  }
  return bad(404, 'not_found');
}
