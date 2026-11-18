// Demo backend for the primary-source review (M2.6): SAMPLE DATA ONLY. Every record, text, claim and count below is an
// invented sample for the demo build (titles end in "(demo)", addresses are on example.org); nothing is fetched, saved
// or sent, and reloading resets everything. Real data come from /admin/api/intel/law-review.
const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const GROUPS = { 1: 'Binding law in force', 2: 'Adopted, not yet in force', 3: 'Drafts and proposals', 4: 'Strategies and policies', 5: 'Other instruments (non-binding, ended, no status)' };
const CHECKLIST = [
  ['official_source', 'Official source found', 'The record cites a source on an official site of the issuing body, gazette or legislature.'],
  ['retrieved', 'Official text retrieved and read', 'The platform holds a readable text of that source (shown on the right).'],
  ['metadata', 'Title, number, date and issuer compared', 'The recorded title, number, dates and issuing body match the official text.'],
  ['provisions', 'Relevant provisions identified', 'The provisions the record relies on are found in the text.'],
  ['quotations', 'Exact quotations recorded', 'The key claims carry an exact quotation from the stored text.'],
  ['currency', 'Currency checked', 'No later amendment, repeal, replacement or lapse contradicts the recorded state.'],
  ['status', 'Legal status confirmed', 'The legal status is stated by the official text or mapped in a review note.'],
].map(([id, label, help]) => ({ id, label, help }));
const CHECK_VALUES = { done: 'Done', not_applicable: 'Not applicable', problem: 'Problem found' };
const DECISIONS = { supported: 'Supported', partly_supported: 'Partly supported', not_supported: 'Not supported', cannot_find: 'Cannot find in the text' };
const BRIEF = { in_force: 'In force', adopted_not_in_force: 'Adopted, not in force', draft_proposal: 'Draft / proposal', repealed: 'Repealed', superseded: 'Superseded', expired: 'Expired', withdrawn: 'Withdrawn', guidance: 'Guidance', standard: 'Standard', strategy_policy: 'Strategy / policy' };
const STATUSES = { announced: 'Announced', drafted: 'Drafted', introduced: 'Introduced in parliament', adopted: 'Adopted', published: 'Published', in_force: 'In force', repealed: 'Repealed' };
const EDITABLE = ['title', 'original_title', 'status', 'binding', 'adopted_on', 'in_force_on', 'summary', 'official_url'];
const TEXT = 'Sample official gazette (demo).\n\nSample Act No. 7 on Automated Decisions (demo)\n\nArticle 1. Scope. This Act applies to automated decision systems used by public bodies.\n\nArticle 2. Register. Every public body shall publish a register of the automated decision systems it uses.\n\nArticle 9. Entry into force. This Act enters into force on 1 January 2026.';

const mk = (i, title, country, kind, status, group, extra = {}) => ({
  id: `00000000-0000-4000-8000-0000000d${String(100 + i).padStart(4, '0')}`, title, original_title: null, country, country_name: { NL: 'Netherlands', FR: 'France', BR: 'Brazil', KE: 'Kenya', CA: 'Canada' }[country], kind, subtype: kind === 'legal' ? 'law' : 'national_ai_strategy',
  status, binding: kind === 'legal', priority_group: group, state: 'not_started', verification_outcome: i % 2 ? 'partially_verified' : 'secondary_only', reviewed_at: null, started_at: null, started_by: null, reviewed_by: null,
  checklist: {}, brief_status: null, brief_status_note: null, brief_status_by: null, decisions: {}, quotes: [], corrections: [], review_note: null, ...extra,
});
const RECORDS = [
  mk(1, 'Sample Act on Automated Decisions (demo)', 'NL', 'legal', 'adopted', 2, { in_force_on: '2026-01-01', adopted_on: '2025-06-12' }),
  mk(2, 'Sample Data Protection Act (demo)', 'FR', 'legal', 'in_force', 1),
  mk(3, 'Sample AI Transparency Act (demo)', 'BR', 'legal', 'in_force', 1),
  mk(4, 'Sample Draft AI Bill (demo)', 'KE', 'legal', 'drafted', 3),
  mk(5, 'Sample National AI Strategy (demo)', 'CA', 'policy', 'adopted', 4),
];
const claimsOf = (r) => [
  { id: 1, field: 'record', claim_text: null, quote: null, method: 'ai', claim_support: 'partly_supported', source_authority: 'tier1_official_primary', origin_table: 'intel_source_checks', origin_id: `d${r.id.slice(-3)}`, origin_part: 'outcome', version_id: 1 },
  { id: 2, field: 'title', claim_text: r.title, quote: 'Sample Act No. 7 on Automated Decisions (demo)', quote_found: true, method: 'ai', claim_support: 'supported', source_authority: 'tier1_official_primary', origin_table: 'intel_source_checks', origin_id: `d${r.id.slice(-3)}`, origin_part: '1', version_id: 1 },
  { id: 3, field: 'status', claim_text: STATUSES[r.status], quote: null, method: 'ai', claim_support: 'not_stated', source_authority: 'tier1_official_primary', origin_table: 'intel_source_checks', origin_id: `d${r.id.slice(-3)}`, origin_part: '2', version_id: 1 },
  { id: 4, field: 'record', claim_text: null, quote: null, method: 'imported_snapshot', claim_support: 'not_assessed', source_authority: 'tier3_reputable_secondary', origin_table: 'intel_evidence', origin_id: `e${r.id.slice(-3)}`, origin_part: '', version_id: null },
].map((c) => ({ ...c, decision: r.decisions[`${c.origin_table}|${c.origin_id}|${c.origin_part}`] ?? null }));
const mapping = (r) => r.status === 'adopted' && r.in_force_on ? { suggested: 'in_force', ambiguous: true, reasons: [`Recorded "adopted" with an entry-into-force date in the past (${r.in_force_on})`] }
  : r.kind === 'policy' ? { suggested: 'strategy_policy', ambiguous: false, reasons: [] } : r.status === 'drafted' ? { suggested: 'draft_proposal', ambiguous: false, reasons: [] } : { suggested: 'in_force', ambiguous: false, reasons: [] };
const blockers = (r) => {
  const out = [];
  const open = CHECKLIST.filter((s) => !r.checklist[s.id]).map((s) => s.label);
  if (open.length) out.push(`Checklist steps not answered: ${open.join(', ')}`);
  if (r.corrections.some((x) => x.proposal_status === 'pending')) out.push('1 proposal(s) for this record are waiting in Verify: decide them first');
  if (mapping(r).ambiguous && !r.brief_status) out.push('The legal status is ambiguous: record the status mapping (review note)');
  return out;
};
const progress = () => ({ total: RECORDS.length, reviewed: RECORDS.filter((r) => r.state === 'reviewed').length, in_progress: RECORDS.filter((r) => r.state === 'in_progress').length, not_started: RECORDS.filter((r) => r.state === 'not_started').length,
  groups: Object.keys(GROUPS).map(Number).filter((g) => RECORDS.some((r) => r.priority_group === g)).map((g) => ({ group: g, label: GROUPS[g], total: RECORDS.filter((r) => r.priority_group === g).length, reviewed: RECORDS.filter((r) => r.priority_group === g && r.state === 'reviewed').length })) });
const detail = (r) => ({
  record: { id: r.id, title: r.title, original_title: null, country: r.country, country_name: r.country_name, kind: r.kind, subtype: r.subtype, status: r.status, state: 'published', version: 3, verification_outcome: r.verification_outcome,
    fields: Object.fromEntries(Object.entries({ title: r.title, status: r.status, binding: r.binding, adopted_on: r.adopted_on, in_force_on: r.in_force_on, summary: 'Sample summary of the instrument (demo).', official_url: 'https://gazette.example.org/act-7' }).filter(([, v]) => v != null)) },
  review: { state: r.state, priority_group: r.priority_group, bulk_published_by: 'Snapshot 2026-11 publication', started_at: r.started_at, started_by: r.started_by, reviewed_at: r.reviewed_at, reviewed_by: r.reviewed_by, review_note: r.review_note, checklist: r.checklist,
    brief_status: r.brief_status, brief_status_note: r.brief_status_note, brief_status_by: r.brief_status_by, reopened_at: r.reopened_at ?? null, reopened_by: r.reopened_by ?? null, reopen_reason: r.reopen_reason ?? null },
  status_mapping: { native: r.status, native_label: STATUSES[r.status] ?? r.status, ...mapping(r) },
  claims: claimsOf(r), decisions: [],
  documents: [{ version_id: 1, url: 'https://gazette.example.org/act-7', title: 'Sample official gazette (demo)', has_text: true, authority: 'tier1_official_primary', retrieved_at: ago(30 * 24) }],
  quotes: r.quotes, corrections: r.corrections, pending_proposals: [],
  options: { checklist: CHECKLIST, check_values: CHECK_VALUES, decisions: DECISIONS, brief_statuses: BRIEF, groups: GROUPS, editable: EDITABLE, statuses: STATUSES },
  blockers: blockers(r),
});

export function lawReviewDemo({ method, seg, q, body, me, can, ok, bad, log }) {
  if (seg[0] !== 'intel' || seg[1] !== 'law-review') return null;
  if (!can('hub')) return bad(403, 'not_allowed');
  if (!seg[2]) {
    let items = RECORDS.filter((r) => (q.state === 'all' ? true : q.state ? r.state === q.state : r.state !== 'reviewed') && (!q.group || String(r.priority_group) === q.group) && (!q.country || r.country === q.country)
      && (!q.q || r.title.toLowerCase().includes(q.q.toLowerCase())));
    items = [...items].sort((a, b) => a.priority_group - b.priority_group || a.title.localeCompare(b.title));
    return ok({ items: items.map((r) => ({ ...r, priority_label: GROUPS[r.priority_group], claims: 4, decided: Object.keys(r.decisions).length, pending_proposals: r.corrections.filter((x) => x.proposal_status === 'pending').length })),
      total: items.length, page: 1, pageSize: 50, progress: progress(), groups: GROUPS });
  }
  if (seg[2] === 'progress') return ok(progress());
  const r = RECORDS.find((x) => x.id === seg[2]);
  if (!r) return bad(404, 'not_found');
  if (method === 'GET' && !seg[3]) return ok(detail(r));
  if (method === 'GET' && seg[3] === 'text') return ok({ version_id: 1, url: 'https://gazette.example.org/act-7', title: 'Sample official gazette (demo)', retrieved_at: ago(30 * 24), sha256: '0d3e5a1b9c7f'.padEnd(64, '0'), available: true, chars: TEXT.length, text: TEXT,
    passages: [{ id: 1, char_start: TEXT.indexOf('Sample Act No. 7'), char_end: TEXT.indexOf('Sample Act No. 7') + 'Sample Act No. 7 on Automated Decisions (demo)'.length }], quotes: r.quotes.filter((x) => !x.withdrawn_at) });
  if (method !== 'POST') return bad(404, 'not_found');
  const b = body ?? {};
  if (r.state === 'reviewed' && seg[3] !== 'reopen') return bad(409, 'reviewed', { message: 'This record is already marked reviewed. An administrator can reopen the review.' });
  const touch = () => { if (r.state === 'not_started') { r.state = 'in_progress'; r.started_at = new Date().toISOString(); r.started_by = me.name; } };
  switch (seg[3]) {
    case 'checklist': touch(); if (b.value === 'open') delete r.checklist[b.step]; else r.checklist[b.step] = { value: b.value, note: b.note ?? null, by: me.name, at: new Date().toISOString() }; log('law review: answered a checklist step (demo)', r.id); return ok({ ok: true });
    case 'claims': {
      if (['not_supported', 'partly_supported'].includes(b.decision) && !(b.note ?? '').trim()) return bad(400, 'note_required', { message: 'Say briefly what the text does not support.' });
      touch(); r.decisions[`${b.origin_table}|${b.origin_id}|${b.origin_part ?? ''}`] = { decision: b.decision, note: b.note ?? null, quote_id: b.quote_id ?? null, by: me.name, at: new Date().toISOString() };
      log('law review: decided a claim against the official text (demo)', r.id); return ok({ ok: true });
    }
    case 'quotes':
      if (seg[5] === 'withdraw') { const x = r.quotes.find((z) => String(z.id) === seg[4]); if (x) { x.withdrawn_at = new Date().toISOString(); } log('law review: withdrew a quotation (demo)', r.id); return ok({ ok: true }); }
      if (TEXT.slice(b.char_start, b.char_end) !== b.text) return bad(400, 'selection_mismatch', { message: 'The quotation is not exactly the stored text at that place. Select it again in the text.' });
      touch(); r.quotes.unshift({ id: r.quotes.length + 1, version_id: 1, char_start: b.char_start, char_end: b.char_end, text: b.text, field: b.field, section: b.section ?? null, by: me.name, at: new Date().toISOString(), withdrawn_at: null });
      log('law review: added an exact quotation from the stored official text (demo)', r.id); return ok({ ok: true, id: r.quotes.length });
    case 'corrections':
      if (!b.reason || b.reason.trim().length < 5) return bad(400, 'invalid', { message: 'A reason is required' });
      touch(); r.corrections.unshift({ id: r.corrections.length + 1, proposal_id: '00000000-0000-4000-8000-0000000d0999', field: b.field, from: r[b.field] ?? null, to: b.value, reason: b.reason, by: me.name, at: new Date().toISOString(), proposal_status: 'pending' });
      log('law review: proposed a field correction (demo; decided in Verify)', r.id); return ok({ ok: true, proposal_id: '00000000-0000-4000-8000-0000000d0999' });
    case 'status-note': touch(); Object.assign(r, { brief_status: b.brief_status, brief_status_note: b.note, brief_status_by: me.name }); log('law review: recorded the legal-status mapping (demo)', r.id); return ok({ ok: true });
    case 'reviewed': {
      // In the demo a waiting correction counts as decided once the record is reviewed (there is no Verify step here).
      r.corrections.forEach((x) => { x.proposal_status = 'approved'; });
      const bl = blockers(r);
      if (bl.length) return bad(409, 'not_ready', { message: bl.join('. '), blockers: bl });
      Object.assign(r, { state: 'reviewed', reviewed_at: new Date().toISOString(), reviewed_by: me.name, review_note: b.note ?? null });
      log('law review: marked a record reviewed by an editor (demo)', r.id); return ok({ ok: true, version: 4 });
    }
    case 'reopen':
      if (me.role !== 'admin') return bad(403, 'not_allowed', { message: 'Only an administrator can reopen a review.' });
      Object.assign(r, { state: 'in_progress', reviewed_at: null, reviewed_by: null, reopened_at: new Date().toISOString(), reopened_by: me.name, reopen_reason: b.reason });
      log('law review: reopened a review (demo)', r.id); return ok({ ok: true });
    default: return bad(404, 'not_found');
  }
}
