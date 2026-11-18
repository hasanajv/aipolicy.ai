// Demo backend for the observatories (M3.0) — the Enforcement & Litigation Tracker workspace with SAMPLE records only.
// Every name is generic ("Sample authority", "Sample company A"); no real organisation, person or enforcement case is
// named, and every record says "(sample)". Nothing is saved; reloading resets it.
const V = (o) => Object.entries(o).map(([code, label]) => ({ code, label: Array.isArray(label) ? label[0] : label, definition: Array.isArray(label) ? label[1] : undefined }));
const STATUS = V({ investigation: ['Investigation', 'An authority has opened an investigation. Nothing has been decided. An investigation is not a finding of wrongdoing.'], complaint: ['Complaint or lawsuit filed', 'The claims are allegations that have not been proven.'],
  preliminary_finding: 'Preliminary finding', final_decision: 'Decision or judgment', under_appeal: 'Decision under appeal', overturned: 'Overturned or annulled', settled: ['Settled', 'A settlement is not a finding of wrongdoing.'], closed_without_finding: 'Closed without a finding' });
const FINDING = V({ none: 'No finding', preliminary_violation: 'Preliminary finding of a violation (not final)', violation: 'Violation found', no_violation: 'No violation found or claim rejected', not_stated: 'Decided; finding not stated in the sources' });
const ACTION = V({ regulatory: 'Regulatory or supervisory action', litigation: 'Court proceedings', other: 'Other proceedings' });
const SANCTION = V({ fine: 'Fine', order: 'Order to comply, stop or change', ban: 'Ban or suspension', warning: 'Warning', reprimand: 'Reprimand', damages: 'Damages or compensation', settlement_payment: 'Settlement payment', other: 'Other', none: 'No sanction' });
const APPEAL = V({ none_known: 'No appeal known', possible: 'Appeal still possible', lodged: 'Appeal lodged', decided: 'Appeal decided', not_applicable: 'Not applicable' });
const FINAL = V({ pending: 'Pending', final: 'Final', unknown: 'Not known' });
const F = (name, label, kind, table, extra = {}) => ({ name, label, kind, table, public: true, required: false, help: null, entity: null, vocab: null, filter: false, ...extra });
const FIELDS = [
  F('title', 'Title', 'text', 'common', { required: true }), F('summary', 'Summary', 'longtext', 'common', { required: true }), F('country', 'Country', 'country', 'common', { required: true }),
  F('other_countries', 'Other countries concerned', 'countries', 'common'), F('jurisdiction', 'Jurisdiction (narrower than the country)', 'text', 'common'), F('date_key', 'Main date', 'date', 'common'),
  F('action_type', 'Type of action', 'enum', 'specific', { vocab: ACTION, required: true, filter: true }), F('procedural_status', 'Procedural status', 'enum', 'specific', { vocab: STATUS, required: true, filter: true }),
  F('finding', 'Finding', 'enum', 'specific', { vocab: FINDING, required: true, filter: true, help: 'Set automatically where no body has decided.' }),
  F('authority_name', 'Authority or court', 'text', 'specific', { required: true }), F('authority_entity_id', 'Authority (entity)', 'entity', 'specific', { entity: { role: 'authority', types: ['AUTH', 'INST', 'DEPT', 'ORG'], nameField: 'authority_name' } }),
  F('respondent_name', 'Respondent', 'text', 'specific', { required: true }), F('respondent_entity_id', 'Respondent (entity)', 'entity', 'specific', { entity: { role: 'respondent', types: ['CO', 'ORG', 'AUTH', 'INST', 'DEPT'], nameField: 'respondent_name' } }),
  F('ai_system_name', 'AI system', 'text', 'specific'), F('legal_frameworks', 'Legal framework', 'list', 'specific'), F('alleged_violation', 'Alleged violation', 'longtext', 'specific', { required: true }),
  F('opened_on', 'Opened', 'date', 'specific'), F('decided_on', 'Decided', 'date', 'specific', { required: 'conditional' }), F('status_as_of', 'Status as of', 'date', 'specific', { required: true }),
  F('outcome', 'Outcome', 'longtext', 'specific', { required: 'conditional' }), F('sanction_type', 'Sanction or measure', 'enum', 'specific', { vocab: SANCTION, filter: true }), F('sanction_amount', 'Amount', 'number', 'specific'),
  F('sanction_currency', 'Currency', 'currency', 'specific', { required: 'conditional' }), F('remedy', 'Remedy', 'longtext', 'specific'), F('appeal_status', 'Appeal', 'enum', 'specific', { vocab: APPEAL, required: 'conditional' }),
  F('final_status', 'Final status', 'enum', 'specific', { vocab: FINAL, required: true, filter: true }), F('official_decision_url', 'Official decision', 'url', 'specific'), F('case_reference', 'Case or decision number', 'text', 'specific'),
  F('respondent_position', 'Position of the respondent', 'longtext', 'specific', { required: 'conditional' }),
];
const SOURCE_TYPES = V({ official_decision: 'Decision of the authority', court_judgment: 'Court judgment or order', court_filing: 'Court filing (complaint, petition)', authority_announcement: 'Announcement of the authority or court', official_register: 'Official register or case database', official_report: 'Official report', respondent_statement: 'Statement by the respondent', press: 'Press', other: 'Other' });
const EVENT_TYPES = V({ opened: 'Investigation opened', complaint_filed: 'Complaint or lawsuit filed', decision: 'Decision or judgment', appeal_lodged: 'Appeal lodged', settlement: 'Settlement', other: 'Other step' });
const RULES = [{ id: 'not_a_finding', text: 'An investigation is never a finding of wrongdoing. The procedural status says how far a matter has got; the finding says what a deciding body found.' }];
const day = (d) => { const t = new Date(); t.setDate(t.getDate() - d); return t.toISOString(); };
const rec = (id, o) => ({ id, dataset: 'enforcement', record_type: 'enf_actions', summary: '', country: 'FR', other_countries: [], jurisdiction: null, date_key: null, finding: null, final_status: null, legal_frameworks: [],
  sources: [], events: [], links: [], claims: [], source_claims: 0, created_by_kind: 'system', origin: 'seed:incident-map', review_note: null, editor_notes: null, reviewer: null, next_review_at: null, record_version: 1,
  updated_at: day(2), created_at: day(3), ...o });
const records = [
  rec('EN-0000SA01', { title: 'Sample authority — Sample company A (sample)', state: 'candidate', procedural_status: 'final_decision', action_type: 'regulatory', authority_name: 'Sample authority', respondent_name: 'Sample company A',
    status_as_of: '2026-01-15', review_note: 'Sample: candidate from an Incident Map case (sample). Write the summary about the legal action; add the dates and the finding.',
    sources: [{ url: 'https://authority.example.org/decisions/1', title: 'Decision 1 (sample)', publisher: 'Sample authority', source_type: 'official_decision', role: 'establishes_status', ok: true, quote: 'Sample quotation.' }],
    links: [{ target_type: 'im_cases', target_id: 'IM-SAMPLE1', relation: 'RELATES_TO', basis: 'shared_source_document', state: 'proposed', target_title: 'Sample incident (sample)', target_public: false }] }),
  rec('EN-0000SA02', { title: 'Sample regulator opens an investigation into Sample company B (sample)', state: 'in_review', procedural_status: 'investigation', finding: 'none', final_status: 'pending', action_type: 'regulatory', country: 'DE',
    authority_name: 'Sample regulator', respondent_name: 'Sample company B', status_as_of: '2026-03-01', summary: 'Sample: the sample regulator says it is examining whether an automated system of the sample company meets the law. Nothing has been decided.',
    alleged_violation: 'Sample: automated decisions without human review.', respondent_position: 'No public statement found in the sources consulted (sample).',
    sources: [{ url: 'https://regulator.example.org/press/2', title: 'Press release (sample)', publisher: 'Sample regulator', source_type: 'authority_announcement', role: 'establishes_status', ok: null }] }),
  rec('EN-0000SA03', { title: 'Sample court — Sample public agency (sample)', state: 'published', procedural_status: 'final_decision', finding: 'violation', final_status: 'final', action_type: 'litigation', country: 'NL',
    authority_name: 'Sample court', respondent_name: 'Sample public agency', status_as_of: '2025-11-20', decided_on: '2025-11-20', outcome: 'Sample: the court ordered the agency to stop using the system.', appeal_status: 'none_known',
    summary: 'Sample: the sample court ruled that the risk-scoring system used by the sample agency breached the right to private life, and ordered it to stop using the system.', alleged_violation: 'Sample: breach of the right to private life.',
    origin: 'manual', created_by_kind: 'person', published_at: day(10),
    sources: [{ url: 'https://court.example.org/judgments/3', title: 'Judgment (sample)', publisher: 'Sample court', source_type: 'court_judgment', role: 'official_decision', ok: true }] }),
];
const check = (r) => {
  const req = FIELDS.filter((f) => f.required === true && (r[f.name] == null || r[f.name] === '' || (Array.isArray(r[f.name]) && !r[f.name].length))).map((f) => f.label);
  const official = r.sources.some((s) => ['official_decision', 'court_judgment', 'court_filing', 'authority_announcement', 'official_register', 'official_report'].includes(s.source_type));
  const items = [
    { id: 'required', ok: !req.length, text: req.length ? `Required fields are empty: ${req.join(', ')}` : 'Every required field is filled in' },
    { id: 'official_source', ok: official, text: official ? 'Official source present' : 'No official source' },
    { id: 'status_source', ok: r.sources.some((s) => ['establishes_status', 'official_decision'].includes(s.role)), text: 'The procedural status has its source' },
    { id: 'reachable', ok: r.sources.some((s) => s.ok === true), warn: true, text: r.sources.some((s) => s.ok === true) ? 'A source is known to open' : 'No source is known to open (not checked yet)' },
    { id: 'person', ok: true, text: 'Publication is by a person: the approval records your name' },
  ];
  if (['investigation', 'complaint'].includes(r.procedural_status)) items.push({ id: 'not_a_finding', ok: true, text: 'Shown publicly with the note: "Not decided. An investigation or a complaint is not a finding of wrongdoing."' });
  return items;
};
const full = (r) => ({ ...r, checklist: check(r), verification: [{ dimension: 'human_review', value: r.state === 'published' ? 'individually_reviewed' : 'not_reviewed', basis: 'approval by a person (sample)' }],
  mentions: [], trail: [{ id: 1, at: r.created_at, actor: r.created_by_kind === 'system' ? 'enforcement seed (sample)' : 'Demo analyst A', actor_kind: r.created_by_kind, action: r.created_by_kind === 'system' ? 'seeded' : 'created', fields: [], note: 'Sample' }],
  versions: { versions: [] }, changes: [] });

export function observatoryDemo({ method, seg, q, body, me, can, ok, bad, log }) {
  if (seg[0] !== 'observatories') return null;
  if (!can('observatories')) return bad(403, 'not_allowed');
  if (!seg[1]) return ok({ items: [{ dataset: 'enforcement', slug: 'enforcement', label: 'Enforcement action', plural: 'Enforcement & Litigation', prefix: 'EN', name: 'AI Regulatory Enforcement & Litigation Tracker (sample data)', status: 'in_development', listed_publicly: false,
    counts: records.reduce((a, r) => ({ ...a, [r.state]: (a[r.state] ?? 0) + 1 }), {}) }] });
  if (seg[1] !== 'enforcement') return bad(404, 'not_found');
  const admin = me.role === 'admin';
  if (seg[2] === 'meta') return ok({ dataset: 'enforcement', slug: 'enforcement', label: 'Enforcement action', plural: 'Enforcement & Litigation', all_fields: FIELDS, enums: { procedural_status: STATUS }, source_types: SOURCE_TYPES, event_types: EVENT_TYPES,
    official_source_types: ['official_decision', 'court_judgment', 'court_filing', 'authority_announcement', 'official_register', 'official_report'], rules: RULES, wording: 'draft', can: { prepare: admin, collect: admin },
    sources: [{ source_id: 'sample-authority-feed', name: 'Sample authority: press releases (sample)', category: 'regulator', country: 'FR', collect: true, connector: 'rss', access: 'public' },
      { source_id: 'sample-court-portal', name: 'Sample court portal (sample)', category: 'court', country: 'NL', collect: false, connector: 'manual', access: 'public' },
      { source_id: 'sample-paid-database', name: 'Sample subscription database (sample)', category: 'company', country: null, collect: false, connector: 'manual', access: 'not_collected_paid', access_note: 'not collected: paid access' }] });
  if (seg[2] === 'prepare' && method === 'POST') { if (!admin) return bad(403, 'not_allowed'); log('linked the sources and created the first candidates (sample)'); return ok({ sources: { total: 3 }, incident_map: { created: 0 }, law_and_standards: { created: 0 } }); }
  if (seg[2] === 'collect' && method === 'POST') { if (!admin) return bad(403, 'not_allowed'); return ok({ sources: 1, queued: 1 }, 202); }
  if (seg[2] === 'entities') return ok({ items: [{ id: 'E-AUTH-0000000001', name: 'Sample authority', type: 'AUTH', country: 'FR', status: 'candidate' }, { id: 'E-CO-0000000002', name: 'Sample company A', type: 'CO', country: null, status: 'candidate' }] });
  if (seg[2] !== 'records') return bad(404, 'not_found');
  if (!seg[3]) {
    if (method === 'POST') { const id = `EN-0000SA${String(records.length + 1).padStart(2, '0')}`; records.unshift(rec(id, { ...body.fields, sources: body.sources ?? [], state: 'candidate', origin: 'manual', created_by_kind: 'person' })); log('created a candidate (sample)', id); return ok({ id, created: true }, 201); }
    let items = records.filter((r) => (q.state === 'open' ? ['candidate', 'in_review'].includes(r.state) : !q.state ? true : r.state === q.state));
    if (q.q) items = items.filter((r) => r.title.toLowerCase().includes(q.q.toLowerCase()));
    return ok({ total: items.length, page: 1, pageSize: 30, items: items.map((r) => ({ ...r, sources: r.sources.length })), counts: Object.entries(records.reduce((a, r) => ({ ...a, [r.state]: (a[r.state] ?? 0) + 1 }), {})).map(([state, n]) => ({ state, n })),
      origins: [{ origin: 'seed:incident-map', n: 2 }, { origin: 'manual', n: 1 }] });
  }
  const r = records.find((x) => x.id === seg[3]);
  if (!r) return bad(404, 'not_found');
  if (!seg[4] && method === 'GET') return ok(full(r));
  if (!seg[4] && method === 'PUT') { Object.assign(r, body.fields ?? {}); if (body.sources) r.sources = body.sources; if (body.links) r.links = body.links; log('edited a record (sample)', r.id); return ok(full(r)); }
  if (seg[4] === 'submit') { r.state = 'in_review'; return ok({ id: r.id, state: r.state }); }
  if (seg[4] === 'publish') {
    const items = check(r);
    if (items.some((x) => !x.ok && !x.warn)) return bad(409, 'checklist_open', { open: items.filter((x) => !x.ok && !x.warn).map((x) => x.text) });
    if (items.some((x) => !x.ok && x.warn) && !body?.acknowledge) return bad(409, 'warnings_unacknowledged', { open: items.filter((x) => !x.ok && x.warn).map((x) => x.text) });
    r.state = 'published'; log('approved and published a record (sample)', r.id); return ok({ id: r.id, state: 'published' });
  }
  if (['reject', 'unpublish'].includes(seg[4])) { if (!body?.reason) return bad(400, 'reason_required'); r.state = seg[4] === 'reject' ? 'rejected' : 'unpublished'; return ok({ id: r.id, state: r.state }); }
  if (seg[4] === 'reopen') { r.state = 'in_review'; return ok({ id: r.id, state: r.state }); }
  if (seg[4] === 'preview') return ok({ id: r.id, title: r.title, procedural_status: r.procedural_status, preview: true, note: 'Sample preview' });
  return bad(404, 'not_found');
}
