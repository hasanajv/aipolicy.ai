// Demo backend for the observatories (M3.0) — the Enforcement & Litigation Tracker, the Procurement & Vendor Database, the
// Impact Assessment Registry, the Evaluation Observatory, the Standards Implementation Tracker and the Accountability & Remedy Observatory workspaces with SAMPLE records only.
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

// ------------------------------------------------------------------ AI Procurement & Vendor Database (sample records only)
const STAGE = V({ planning: 'Planned (prior information)', tender: ['Tender', 'A tender is not an award: no supplier has been chosen.'], award: ['Award', 'An award is not a deployment.'], contract: ['Contract', 'A contract is not a deployment.'] });
const CLAUSE = V({ disclosed: 'Disclosed', not_disclosed: ['Not disclosed', 'The documents consulted do not disclose such a clause.'] });
const USE = V({ not_evidenced: ['Use not evidenced', 'An award or a contract is not a deployment.'], evidenced: 'Use stated in a source' });
const TECH = V({ natural_language: 'Language technology (chatbots, NLP, speech)', automated_decision: 'Automated decision-making or scoring', computer_vision: 'Computer vision', not_stated: 'Not stated in the sources' });
const PR_FIELDS = [
  F('title', 'Title', 'text', 'common', { required: true }), F('summary', 'Summary', 'longtext', 'common', { required: true }), F('country', 'Country', 'country', 'common', { required: true }),
  F('procurement_stage', 'Stage', 'enum', 'specific', { vocab: STAGE, required: true, filter: true, help: 'The furthest stage the sources show. A tender is not an award.' }),
  F('authority_name', 'Contracting authority', 'text', 'specific', { required: true }), F('supplier_name', 'Supplier', 'text', 'specific', { required: 'conditional', help: 'Only with an award. The supplier is not necessarily the developer of the model.' }),
  F('model_developer_name', 'Developer of the model or system', 'text', 'specific', { help: 'Only where a source states it. Never copied from the supplier.' }), F('model_developer_source_url', 'Developer: source', 'url', 'specific', { required: 'conditional' }),
  F('technology', 'AI technology', 'enum', 'specific', { vocab: TECH, required: true, filter: true }), F('value_amount', 'Value', 'number', 'specific'), F('value_currency', 'Currency', 'currency', 'specific', { required: 'conditional' }),
  F('value_source_url', 'Value: source', 'url', 'specific', { required: 'conditional' }), F('status_as_of', 'Status as of', 'date', 'specific', { required: true }),
  F('deployment_status', 'Use of the system', 'enum', 'specific', { vocab: USE, required: true, filter: true, help: 'An award is not a deployment. "Use stated" needs its own source.' }),
  ...['oversight', 'audit', 'transparency', 'data_protection', 'accountability'].map((c) => F(`${c}_clause_status`, `${c.replace('_', ' ')} clause`.replace(/^./, (x) => x.toUpperCase()), 'enum', 'specific', { vocab: CLAUSE, required: true, help: 'Disclosed (quote it) or not disclosed in the documents consulted. Never inferred.' })),
];
const PR_SOURCE_TYPES = V({ tender_notice: 'Contract notice (call for tenders)', award_notice: 'Award notice', contract_document: 'Contract or framework agreement (published)', official_register: 'Official contract register or open-data record', press: 'Press', other: 'Other' });
const prec = (id, o) => rec(id, { dataset: 'procurement', record_type: 'pr_procurements', origin: 'collector:sample-tender-portal', deployment_status: 'not_evidenced', procurement_stage: 'tender', ...o });
const PR_RECORDS = [
  prec('PR-0000SA01', { title: 'Sample authority — call for tenders for a citizen-enquiry chatbot (sample)', state: 'candidate', country: 'FR', authority_name: 'Sample authority', technology: 'natural_language', status_as_of: '2026-10-01',
    review_note: 'Sample: collected from a sample tender portal; selected by the written rule (strong term: chatbot). A tender is not an award. Fill the sector and the five clauses.',
    sources: [{ url: 'https://tenders.example.org/notices/1', title: 'Contract notice (sample)', publisher: 'Sample tender portal', source_type: 'tender_notice', role: 'establishes_status', ok: null }] }),
  prec('PR-0000SA02', { title: 'Sample municipality — award for a benefits risk-scoring tool (sample)', state: 'in_review', country: 'NL', procurement_stage: 'award', authority_name: 'Sample municipality', supplier_name: 'Sample vendor B',
    technology: 'automated_decision', value_amount: 250000, value_currency: 'EUR', value_source_url: 'https://tenders.example.org/notices/2', status_as_of: '2026-09-15',
    summary: 'Sample: the sample municipality awarded a contract for a risk-scoring tool to the sample vendor. The award notice does not say whether the tool is in use.',
    oversight_clause_status: 'not_disclosed', audit_clause_status: 'not_disclosed', transparency_clause_status: 'not_disclosed', data_protection_clause_status: 'not_disclosed', accountability_clause_status: 'not_disclosed',
    sources: [{ url: 'https://tenders.example.org/notices/2', title: 'Award notice (sample)', publisher: 'Sample municipality', source_type: 'award_notice', role: 'establishes_status', ok: true }],
    links: [{ target_type: 'algo_systems', target_id: 'SAMPLE-SYS-1', relation: 'RELATES_TO', basis: 'shared_entity_and_name', state: 'proposed', note: 'Proposed by rule: the same contracting authority (entity) + the supplier is the entry’s developer (sample).', target_title: 'Sample register entry (sample)', target_public: false }] }),
  prec('PR-0000SA03', { title: 'Sample agency — contract for document image recognition (sample)', state: 'published', country: 'DE', procurement_stage: 'contract', authority_name: 'Sample agency', supplier_name: 'Sample integrator C', technology: 'computer_vision',
    model_developer_name: 'Sample model lab D', model_developer_source_url: 'https://lab.example.org/press/1', status_as_of: '2026-06-30', origin: 'manual', created_by_kind: 'person', published_at: day(12),
    summary: 'Sample: the sample agency signed a contract with the sample integrator for image recognition of scanned forms; the integrator resells a model of the sample lab, which the lab’s own announcement states.',
    oversight_clause_status: 'disclosed', oversight_clause_text: 'Sample: every automated reading is checked by a caseworker before a decision.', audit_clause_status: 'not_disclosed', transparency_clause_status: 'not_disclosed', data_protection_clause_status: 'disclosed',
    data_protection_clause_text: 'Sample: processing only on servers in the EU.', accountability_clause_status: 'not_disclosed',
    sources: [{ url: 'https://agency.example.org/contracts/3.pdf', title: 'Contract (sample)', publisher: 'Sample agency', source_type: 'contract_document', role: 'establishes_status', ok: true, quote: 'Sample quotation.' }] }),
];
const prCheck = (r) => {
  const req = PR_FIELDS.filter((f) => f.required === true && (r[f.name] == null || r[f.name] === '')).map((f) => f.label);
  const award = ['award', 'contract'].includes(r.procurement_stage);
  const official = r.sources.some((s) => ['tender_notice', 'award_notice', 'contract_document', 'official_register'].includes(s.source_type));
  return [
    { id: 'required', ok: !req.length, text: req.length ? `Required fields are empty: ${req.join(', ')}` : 'Every required field is filled in' },
    { id: 'official_source', ok: official, text: official ? 'Official source present' : 'No official source' },
    { id: 'tender_not_award', ok: award || !r.supplier_name, text: award || !r.supplier_name ? 'No award facts on a record without an award' : 'A tender is not an award: a supplier is recorded although the sources show no award' },
    { id: 'developer_rule', ok: !r.model_developer_name || !!r.model_developer_source_url, text: !r.model_developer_name ? 'No developer recorded (the supplier is not assumed to be the developer)' : 'The developer has its own source' },
    { id: 'reachable', ok: r.sources.some((s) => s.ok === true), warn: true, text: r.sources.some((s) => s.ok === true) ? 'A source is known to open' : 'No source is known to open (not checked yet)' },
    { id: 'person', ok: true, text: 'Publication is by a person: the approval records your name' },
    { id: 'notes', ok: true, text: `Shown publicly with the notes: ${award ? '' : '"A tender is not an award." '}"An award is not a deployment." "The supplier is not necessarily the developer."` },
  ];
};
// ------------------------------------------------------------------ AI Impact Assessment Registry (sample records only)
const IA_TYPE = V({ algorithmic_impact: ['Algorithmic or AI impact assessment', 'An assessment of the impacts of an automated decision system or AI system.'], dpia: 'Data protection impact assessment (DPIA)',
  fundamental_rights: 'Fundamental-rights impact assessment', not_stated: 'Kind not stated in the sources' });
const IA_COMPLETION = V({ planned: ['Planned', 'A planned assessment is not a completed one.'], completed: ['Completed (as stated by a source)', 'This does not show that the system is lawful, safe or fair.'], not_stated: 'Completion not stated in the sources' });
const IA_AVAIL = V({ published: 'Document published', on_request: 'Available on request', not_published: 'Not published', not_stated: 'Availability not stated' });
const IA_CONTENT = V({ stated: 'Stated in the document', not_stated: ['Not stated in the document', 'The documents consulted do not address this.'] });
const IA_FIELDS = [
  F('title', 'Title', 'text', 'common', { required: true }), F('summary', 'Summary', 'longtext', 'common', { required: true, help: 'In our own words. Never "the system is safe/lawful/compliant".' }), F('country', 'Country', 'country', 'common', { required: true }),
  F('assessment_type', 'Kind of assessment', 'enum', 'specific', { vocab: IA_TYPE, required: true, filter: true }),
  F('completion_status', 'Completion', 'enum', 'specific', { vocab: IA_COMPLETION, required: true, filter: true, help: 'Only as a source states it. A planned or required assessment is not a completed one.' }),
  F('completion_source_url', 'Completion: source', 'url', 'specific', { required: 'conditional' }), F('authority_name', 'Organisation responsible for the system', 'text', 'specific', { required: true }),
  F('ai_system_name', 'System assessed (as named)', 'text', 'specific'), F('document_availability', 'Public availability', 'enum', 'specific', { vocab: IA_AVAIL, required: true, filter: true }),
  F('document_url', 'Document address', 'url', 'specific', { required: 'conditional' }),
  F('risk_level_stated', 'Risk or impact level (as stated)', 'text', 'specific', { help: 'Verbatim from the document. Never computed from answers or inferred.' }),
  ...['risks', 'affected_groups', 'consultation', 'mitigation', 'oversight', 'monitoring'].map((c) => F(`${c}_status`, c.replace('_', ' ').replace(/^./, (x) => x.toUpperCase()), 'enum', 'specific', { vocab: IA_CONTENT, required: true, help: 'Stated in the document (quote it) or not stated. Never inferred.' })),
];
const IA_SOURCE_TYPES = V({ assessment_document: 'Assessment document (or its published results)', official_register: 'Official register or open-data record', authority_publication: 'Publication of the organisation', other: 'Other' });
const iarec = (id, o) => rec(id, { dataset: 'impact-assessments', record_type: 'ia_assessments', origin: 'seed:algorithm-register', completion_status: 'not_stated', document_availability: 'not_stated', ...o });
const IA_RECORDS = [
  iarec('IA-0000SA01', { title: 'Sample municipality — DPIA of a document scanner (sample)', state: 'candidate', country: 'NL', assessment_type: 'dpia', authority_name: 'Sample municipality', ai_system_name: 'Sample document scanner',
    review_note: 'Sample: candidate from a sample register entry that names a DPIA. The address given is a guidance page, not the document. Completion is not stated.',
    sources: [{ url: 'https://register.example.org/entries/1', title: 'Register entry (sample)', publisher: 'Sample register', source_type: 'official_register', role: 'establishes_status', ok: null }],
    links: [{ target_type: 'algo_systems', target_id: 'SAMPLE-SYS-2', relation: 'ASSESSES', basis: 'seed_origin', state: 'proposed', note: 'Two signals: the register entry itself states this assessment and names the same public body (sample).', target_title: 'Sample register entry (sample)', target_public: false }] }),
  iarec('IA-0000SA02', { title: 'Sample agency — algorithmic impact assessment of a triage tool (sample)', state: 'in_review', country: 'CA', assessment_type: 'algorithmic_impact', authority_name: 'Sample agency', ai_system_name: 'Sample triage tool',
    completion_status: 'completed', completion_source_url: 'https://agency.example.org/aia.pdf', document_availability: 'published', document_url: 'https://agency.example.org/aia.pdf', risk_level_stated: 'Impact Level: 2', risk_level_basis: 'register_extract',
    summary: 'Sample: the sample agency published the results of its algorithmic impact assessment of a tool that sorts applications. The level was copied from the register and is not yet checked in the document.',
    risks_status: 'not_stated', affected_groups_status: 'not_stated', consultation_status: 'not_stated', mitigation_status: 'not_stated', oversight_status: 'not_stated', monitoring_status: 'not_stated',
    sources: [{ url: 'https://agency.example.org/aia.pdf', title: 'AIA results (sample)', publisher: 'Sample agency', source_type: 'assessment_document', role: 'establishes_status', ok: true }] }),
  iarec('IA-0000SA03', { title: 'Sample ministry — fundamental-rights impact assessment of a benefits model (sample)', state: 'published', country: 'DE', assessment_type: 'fundamental_rights', authority_name: 'Sample ministry', ai_system_name: 'Sample benefits model',
    completion_status: 'completed', completion_source_url: 'https://ministry.example.org/fria.pdf', document_availability: 'published', document_url: 'https://ministry.example.org/fria.pdf', origin: 'manual', created_by_kind: 'person', published_at: day(9),
    summary: 'Sample: the sample ministry published a fundamental-rights impact assessment of a model that prioritises benefit claims for review. The document lists the groups it considered and the safeguards it describes.',
    risks_status: 'stated', affected_groups_status: 'stated', consultation_status: 'not_stated', mitigation_status: 'stated', oversight_status: 'stated', monitoring_status: 'not_stated',
    sources: [{ url: 'https://ministry.example.org/fria.pdf', title: 'FRIA (sample)', publisher: 'Sample ministry', source_type: 'assessment_document', role: 'establishes_status', ok: true, quote: 'Sample quotation.' }] }),
];
const iaCheck = (r) => {
  const req = IA_FIELDS.filter((f) => f.required === true && (r[f.name] == null || r[f.name] === '')).map((f) => f.label);
  const official = r.sources.some((s) => ['assessment_document', 'official_register', 'authority_publication'].includes(s.source_type));
  const level = !r.risk_level_stated || r.risk_level_basis === 'checked_in_document';
  return [
    { id: 'required', ok: !req.length, text: req.length ? `Required fields are empty: ${req.join(', ')}` : 'Every required field is filled in' },
    { id: 'official_source', ok: official, text: official ? 'Official source present' : 'No official source' },
    { id: 'not_certification', ok: true, text: 'The title and summary do not present the assessment as proof that the system is lawful, safe or fair' },
    { id: 'risk_level', ok: level, text: !r.risk_level_stated ? 'No level recorded (none is ever inferred)' : level ? 'The level is as stated in the document, with its source' : 'The level was copied from the Algorithm Register’s extraction: check it in the document' },
    { id: 'reachable', ok: r.sources.some((s) => s.ok === true), warn: true, text: r.sources.some((s) => s.ok === true) ? 'A source is known to open' : 'No source is known to open (not checked yet)' },
    { id: 'person', ok: true, text: 'Publication is by a person: the approval records your name' },
    { id: 'notes', ok: true, text: `Shown publicly with the notes: "An assessment documents what an organisation examined; it does not show that the system is lawful, safe or fair."${r.completion_status === 'completed' ? '' : ' "Not stated as completed."'}` },
  ];
};
const EV_TYPE = V({ pre_deployment_test: 'Pre-deployment test', audit: 'Audit', peer_review: ['Peer review of a system', 'A review of a system by qualified experts.'], benchmark_study: 'Benchmark study', research_study: 'Research study', other: 'Other evaluation', not_stated: 'Kind not stated in the sources' });
const EV_INDEP = V({ independent_stated: ['Independent (as stated by a source)', 'A source cited on the record states that the evaluator is independent.'], commissioned: 'Commissioned by the developer or the user', joint_with_developer: 'Carried out with the developer',
  self_reported_by_developer: ['Self-reported by the developer', 'The developer of the system evaluated it. A self-reported evaluation is not an independent one.'], internal_to_deployer: 'Internal to the organisation using the system', not_stated: ['Independence not stated', 'The sources do not say whether the evaluator is independent. It is not assumed.'] });
const EV_SCOPE = V({ stated: ['Stated in the report', 'A result applies only to this.'], not_stated: 'Not stated in the report' });
const EV_FIELDS = [
  F('title', 'Title', 'text', 'common', { required: true }), F('summary', 'Summary', 'longtext', 'common', { required: true, help: 'In our own words. Never "the system is safe/compliant/fair"; never a pass/fail or a score the report does not state.' }), F('country', 'Country of the evaluator', 'country', 'common', { required: true }),
  F('evaluation_type', 'Kind of evaluation', 'enum', 'specific', { vocab: EV_TYPE, required: true, filter: true }), F('system_name', 'System or model evaluated (as named)', 'text', 'specific', { required: true }),
  F('version_status', 'Version tested: stated?', 'enum', 'specific', { vocab: EV_SCOPE, required: true, filter: true, help: 'A result applies only to the version tested.' }), F('version_tested', 'Version tested', 'text', 'specific', { required: 'conditional' }),
  F('configuration_status', 'Configuration tested: stated?', 'enum', 'specific', { vocab: EV_SCOPE, required: true }), F('tested_status', 'Test period: stated?', 'enum', 'specific', { vocab: EV_SCOPE, required: true }),
  F('evaluator_name', 'Evaluator', 'text', 'specific', { required: true, help: 'Who performed the evaluation, as a source states it. Never assumed.' }), F('evaluator_source', 'Evaluator: source', 'url', 'specific', { required: 'conditional' }),
  F('independence', 'Independence', 'enum', 'specific', { vocab: EV_INDEP, required: true, filter: true, help: 'Only as a source states it. An evaluation by the developer is self-reported.' }),
  F('report_url', 'Report address', 'url', 'specific', { required: 'conditional' }), F('outcome_stated', 'Pass/fail, score or rating (as stated)', 'text', 'specific', { help: 'Verbatim from the report. Never computed, never inferred.' }),
];
const EV_SOURCE_TYPES = V({ evaluation_report: 'Evaluation, test or audit report', official_register: 'Official register or open-data record', developer_publication: 'Publication of the developer (self-report)', other: 'Other' });
const evrec = (id, o) => rec(id, { dataset: 'evaluations', record_type: 'evo_evaluations', origin: 'seed:algorithm-register', independence: 'not_stated', report_availability: 'not_stated', ...o });
export const EV_RECORDS = [
  evrec('EV-0000SA01', { title: 'Sample agency — peer review of a triage model (sample)', state: 'candidate', country: 'CA', evaluation_type: 'peer_review', system_name: 'Sample triage model', report_availability: 'published', report_url: 'https://agency.example.org/peer-review.pdf',
    review_note: 'Sample: candidate from a sample register entry that links a peer review. Who reviewed, independence, version and test dates are not yet recorded: read them in the report.',
    sources: [{ url: 'https://register.example.org/entries/7', title: 'Register entry (sample)', publisher: 'Sample register', source_type: 'official_register', role: 'establishes_status', ok: null }, { url: 'https://agency.example.org/peer-review.pdf', title: 'Peer review (sample)', source_type: 'evaluation_report', role: 'supporting', ok: null }],
    links: [{ target_type: 'algo_systems', target_id: 'SAMPLE-SYS-3', relation: 'EVALUATES', basis: 'seed_origin', state: 'proposed', note: 'Two signals: the register entry itself links this report and names the same public body (sample).', target_title: 'Sample register entry (sample)', target_public: false }] }),
  evrec('EV-0000SA02', { title: 'Sample institute — pre-deployment test of Sample Model 1.0 (sample)', state: 'in_review', country: 'GB', evaluation_type: 'pre_deployment_test', system_name: 'Sample Model', origin: 'collector:sample-institute-sitemap',
    version_status: 'stated', version_tested: '1.0 (sample)', configuration_status: 'not_stated', tested_status: 'stated', evaluator_name: 'Sample institute', evaluator_source: 'https://institute.example.org/report', independence: 'joint_with_developer',
    report_availability: 'published', report_url: 'https://institute.example.org/report',
    summary: 'Sample: the sample institute tested version 1.0 of a sample model before release, with access given by the developer. The report states the tasks and the results; it states no pass or fail.',
    sources: [{ url: 'https://institute.example.org/report', title: 'Report (sample)', publisher: 'Sample institute', source_type: 'evaluation_report', role: 'establishes_status', ok: true }] }),
  evrec('EV-0000SA03', { title: 'Sample developer — model card evaluation of Sample Model 2 (sample)', state: 'published', country: 'US', evaluation_type: 'benchmark_study', system_name: 'Sample Model 2', origin: 'manual', created_by_kind: 'person', published_at: day(5),
    version_status: 'stated', version_tested: '2.0 (sample)', configuration_status: 'stated', tested_status: 'not_stated', evaluator_name: 'Sample developer', evaluator_source: 'https://developer.example.org/model-card', independence: 'self_reported_by_developer',
    report_availability: 'published', report_url: 'https://developer.example.org/model-card',
    summary: 'Sample: the developer of a sample model published benchmark results for version 2.0 in its model card. A self-reported evaluation, not an independent one.',
    sources: [{ url: 'https://developer.example.org/model-card', title: 'Model card (sample)', publisher: 'Sample developer', source_type: 'developer_publication', role: 'establishes_status', ok: true }] }),
];
const evCheck = (r) => {
  const req = EV_FIELDS.filter((f) => f.required === true && (r[f.name] == null || r[f.name] === '')).map((f) => f.label);
  const official = r.sources.some((s) => ['evaluation_report', 'official_register', 'developer_publication'].includes(s.source_type));
  const scope = ['version_status', 'configuration_status', 'tested_status'].every((k) => r[k]);
  const self = r.independence === 'self_reported_by_developer';
  return [
    { id: 'required', ok: !req.length, text: req.length ? `Required fields are empty: ${req.join(', ')}` : 'Every required field is filled in' },
    { id: 'official_source', ok: official, text: official ? 'Primary source present' : 'No primary source' },
    { id: 'not_certification', ok: true, text: 'The title and summary do not say that the system is safe, secure, compliant, lawful or fair' },
    { id: 'scope_answered', ok: scope, text: scope ? 'The version, configuration and date tested are recorded (stated or not stated)' : 'A result applies only to the version, configuration and date tested: say whether the report states each' },
    { id: 'evaluator_source', ok: !r.evaluator_name || !!r.evaluator_source, text: !r.evaluator_name ? 'Evaluator not yet recorded (never assumed)' : r.evaluator_source ? 'The evaluator has its source' : 'Who performed the evaluation needs a source' },
    { id: 'self_report', ok: true, text: self ? 'Self-reported by the developer (labelled as such)' : 'Not an evaluation by the developer' },
    { id: 'person', ok: true, text: 'Publication is by a person: the approval records your name' },
    { id: 'notes', ok: true, text: `Shown publicly with the notes: "This result applies only to the version, configuration and date tested. It does not show that the system is safe, fair or compliant."${self ? ' "Self-reported by the developer."' : r.independence === 'not_stated' ? ' "Independence not stated."' : ''}` },
  ];
};
const ST_TYPE = V({ legal_recognition: ['Recognition in law', 'A law or an official act references the standard.'], national_adoption: 'Adoption by another standards body', public_sector_application: ['Use stated by a public body', 'A public body states, for example in its algorithm register entry, that a standard is used for a system.'],
  certification_stated: 'Certification stated', other: 'Other evidence', not_stated: 'Kind not stated' });
const ST_STATUS = V({ stated_referenced: ['Referenced in law (as the official act states)', 'Shown only with the official reference.'], stated_adopted: 'Adopted (as the adopting body states)', stated_applied: ['Use stated by the body', 'The body states that it uses or applies the standard. The tracker does not check how, or whether the system meets it.'],
  stated_planned: ['Planned (as the body states)', 'A plan is not an adoption.'], not_determined: ['No claim recorded yet', 'A person has not yet recorded what the source states.'] });
const ST_VERSION = V({ stated: ['Stated by the source', 'The record concerns that version only.'], not_stated: ['Not stated by the source', 'The record is linked to no edition.'] });
const ST_FIELDS = [
  F('title', 'Title', 'text', 'common', { required: true }), F('summary', 'Summary', 'longtext', 'common', { required: true, help: 'In our own words: who states what about which version. Never "X complies with / conforms to / implements the standard".' }), F('country', 'Country (of the body or law)', 'country', 'common', { required: true }),
  F('standard_reference', 'Standard (as the source names it)', 'text', 'specific', { required: true }), F('standard_body', 'Body that publishes the standard', 'text', 'specific', { required: true }),
  F('version_status', 'Version: stated?', 'enum', 'specific', { vocab: ST_VERSION, required: true, filter: true, help: 'Versions are separate. Stated only when the source names it.' }), F('standard_version', 'Version (as stated)', 'text', 'specific', { required: 'conditional' }),
  F('evidence_type', 'Kind of evidence', 'enum', 'specific', { vocab: ST_TYPE, required: true, filter: true }),
  F('adoption_status', 'What the source states', 'enum', 'specific', { vocab: ST_STATUS, required: true, filter: true, help: 'Only what a source states, with the body it names. A publication is not an adoption.' }),
  F('official_reference', 'Official reference (the act)', 'longtext', 'specific', { required: 'conditional' }),
  F('adopting_body_name', 'Body that adopts, references, applies or certifies (as the source names it)', 'text', 'specific', { required: 'conditional', help: 'Only as a source names it. Never assumed.' }), F('adopter_source', 'That body: source', 'url', 'specific', { required: 'conditional' }),
  F('evidence_text', 'The source’s own words', 'longtext', 'specific', { required: 'conditional', help: 'A short passage of the evidence, verbatim. Never the text of a standard.' }),
];
const ST_SOURCE_TYPES = V({ official_journal: 'Official journal or gazette (an official act)', official_register: 'Official register or open-data record', standards_body_publication: 'Free public page of a standards body', other: 'Other' });
const strec = (id, o) => rec(id, { dataset: 'standards-implementation', record_type: 'std_adoptions', origin: 'seed:algorithm-register', adoption_status: 'not_determined', text_access: 'not_stated', ...o });
const ST_RECORDS = [
  strec('ST-0000SA01', { title: 'Sample municipality — Sample Standard 2.0 named in the algorithm register entry for a sample reader (sample)', state: 'candidate', country: 'NL', standard_reference: 'Sample Standard 2.0', standard_body: 'Sample standards body',
    version_status: 'stated', standard_version: '2.0', evidence_type: 'public_sector_application', evidence_text: 'The reader follows Sample Standard 2.0 (sample).',
    review_note: 'Sample: candidate from a sample register entry that names a standard. Who states what is not yet recorded: read the entry. Never write that the body or the system complies.',
    sources: [{ url: 'https://register.example.org/entries/12', title: 'Register entry (sample)', publisher: 'Sample register', source_type: 'official_register', role: 'establishes_status', ok: null }],
    links: [{ target_type: 'algo_systems', target_id: 'SAMPLE-SYS-4', relation: 'RELATES_TO', basis: 'seed_origin', state: 'proposed', note: 'Two signals: the register entry itself names this standard and the same public body (sample).', target_title: 'Sample register entry (sample)', target_public: false }] }),
  strec('ST-0000SA02', { title: 'Sample official journal — reference of the sample harmonised standard EN 00000:2026 published (sample decision)', state: 'in_review', country: 'EU', origin: 'seed:official-journal', standard_reference: 'EN 00000:2026 (sample)', standard_body: 'Sample European standards bodies',
    version_status: 'stated', standard_version: '2026', evidence_type: 'legal_recognition', adoption_status: 'stated_referenced', official_reference: 'Sample implementing decision 2026/1 (sample)', adopting_body_name: 'Sample commission', adopter_source: 'https://journal.example.org/act/2026-1',
    evidence_text: 'The reference of the sample harmonised standard is hereby published (sample).',
    summary: 'Sample: the sample decision publishes the reference of a sample harmonised standard, version 2026. The decision publishes a reference; it does not show that any product complies.',
    sources: [{ url: 'https://journal.example.org/act/2026-1', title: 'Sample decision (sample)', publisher: 'Sample official journal', source_type: 'official_journal', role: 'establishes_status', ok: true }],
    links: [{ target_type: 'intel_records', target_id: 'SAMPLE-LAW-1', relation: 'REFERENCED_IN_LAW', basis: 'shared_entity_and_name', state: 'proposed', note: 'Proposed by rule (two signals): the instrument number named by the official reference is in the title + its official address identifies the same instrument (sample).', target_title: 'Sample law (sample)', target_public: false }] }),
  strec('ST-0000SA03', { title: 'Sample agency — use of Sample Framework 1.0 stated in its inventory (sample)', state: 'published', country: 'US', origin: 'manual', created_by_kind: 'person', published_at: day(4), standard_reference: 'Sample Framework 1.0', standard_body: 'Sample institute',
    version_status: 'stated', standard_version: '1.0', evidence_type: 'public_sector_application', adoption_status: 'stated_applied', adopting_body_name: 'Sample agency', adopter_source: 'https://inventory.example.org/7', evidence_text: 'The tool documentation follows Sample Framework 1.0 (sample).',
    summary: 'Sample: the sample agency states in its inventory that the documentation of a sample tool follows version 1.0 of a sample framework. The tracker does not check the tool.',
    sources: [{ url: 'https://inventory.example.org/7', title: 'Inventory entry (sample)', publisher: 'Sample agency', source_type: 'official_register', role: 'establishes_status', ok: true }] }),
];
const stCheck = (r) => {
  const req = ST_FIELDS.filter((f) => f.required === true && (r[f.name] == null || r[f.name] === '')).map((f) => f.label);
  const claim = r.adoption_status && r.adoption_status !== 'not_determined';
  return [
    { id: 'required', ok: !req.length, text: req.length ? `Required fields are empty: ${req.join(', ')}` : 'Every required field is filled in' },
    { id: 'never_complies', ok: true, text: 'The title and summary do not say that anything complies with or conforms to a standard' },
    { id: 'claim_recorded', ok: !!claim, text: claim ? 'What the source states is recorded, with the body it names' : 'No claim recorded yet: record what the source states, with the body it names, or reject the candidate' },
    { id: 'adopter_source', ok: !r.adopting_body_name || !!r.adopter_source, text: !r.adopting_body_name ? 'No adopting body recorded (never assumed)' : r.adopter_source ? 'The body has the source that names it' : 'The adopting body needs a source' },
    { id: 'official_reference', ok: r.adoption_status !== 'stated_referenced' || !!r.official_reference, text: r.adoption_status === 'stated_referenced' ? 'The recognition in law has its official reference' : 'No recognition in law recorded' },
    { id: 'person', ok: true, text: 'Publication is by a person: the approval records your name' },
    { id: 'notes', ok: true, text: `Shown publicly with the note: "A standard’s publication is not its adoption, and this record does not show that anyone complies with the standard."` },
  ];
};
const AM_TYPE = V({ administrative_complaint: ['Complaint to an authority', 'A complaint route to a supervisory authority such as a data protection authority.'], right_to_explanation: 'Right to an explanation', human_review: 'Human review or intervention',
  ombuds_complaint: 'Complaint to an ombuds', judicial_remedy: 'Judicial remedy', other: 'Other mechanism' });
const AM_PRACTICAL = V({ documented_procedure: ['Procedure documented by the institution', 'An official page describes how the mechanism is used. Not evidence that it works well.'], observed_in_use: ['Use documented by a source', 'A source with its period shows that the mechanism has been used.'],
  reported_unavailable: 'Reported as not available in practice', not_assessed: ['Practical availability not assessed', 'A right in law is not evidence that it is available in practice.'] });
const AM_LEGAL = V({ quoted: 'Quoted from the official text', named: 'Named by a source, not yet quoted', none_stated: 'No legal basis stated', not_checked: 'Not yet checked' });
const AM_FIELDS = [
  F('title', 'Title', 'text', 'common', { required: true }), F('summary', 'Summary', 'longtext', 'common', { required: true, help: 'In our own words: what the sources state. Never "you can/should …", never what a person is entitled to.' }), F('country', 'Country or jurisdiction', 'country', 'common', { required: true }),
  F('mechanism_type', 'Kind of mechanism', 'enum', 'specific', { vocab: AM_TYPE, required: true, filter: true }), F('institution_name', 'Institution (as a source names it)', 'text', 'specific', { required: 'conditional' }),
  F('legal_basis_status', 'Legal basis', 'enum', 'specific', { vocab: AM_LEGAL, required: true, filter: true, help: 'The formal side only; never evidence of practice.' }), F('legal_basis_text', 'Provision: text as published', 'longtext', 'specific', { required: 'conditional' }),
  F('legal_basis_source', 'Legal basis: source (official text)', 'url', 'specific', { required: 'conditional' }),
  F('practical_status', 'Practical availability', 'enum', 'specific', { vocab: AM_PRACTICAL, required: true, filter: true, help: 'Its own source, never the legal text.' }), F('practical_source', 'Practical availability: source', 'url', 'specific', { required: 'conditional' }),
  F('use_text', 'Evidence of use: as the source states it', 'longtext', 'specific', { help: 'Only with its source and the period it covers.' }),
];
const AM_SOURCE_TYPES = V({ official_legal_text: 'Official text of a law or treaty', institution_page: 'Official page of the institution (complaint or guidance page)', annual_report: 'Annual report or statistics of the institution', other: 'Other' });
const amrec = (id, o) => rec(id, { dataset: 'accountability', record_type: 'acc_mechanisms', origin: 'seed:institution-page', legal_basis_status: 'not_checked', practical_status: 'not_assessed', use_status: 'not_stated', ...o });
const AM_RECORDS = [
  amrec('AM-0000SA01', { title: 'Sample authority — Complaint to an authority (sample)', state: 'candidate', country: 'NL', mechanism_type: 'administrative_complaint', institution_name: 'Sample authority',
    practical_status: 'documented_procedure', practical_source: 'https://authority.example.org/complaints',
    review_note: 'Sample: candidate from the official complaint page of a sample authority. Record the legal basis from the official text; who may use the route, time limits and costs only as the page states them.',
    sources: [{ url: 'https://authority.example.org/complaints', title: 'Complaints (sample)', publisher: 'Sample authority', source_type: 'institution_page', role: 'establishes_status', ok: true }],
    links: [{ target_type: 'obs_records', target_id: 'EN-0000SA01', relation: 'RELATES_TO', basis: 'shared_entity_and_name', state: 'proposed', note: 'Proposed by rule (two signals): the same institution + a document on its website (sample).', target_title: 'Sample enforcement action (sample)', target_public: false }] }),
  amrec('AM-0000SA02', { title: 'Sample Act, Article 7(1) — Right to an explanation (sample)', state: 'in_review', country: 'EU', origin: 'seed:legal-text', mechanism_type: 'right_to_explanation', legal_basis_status: 'quoted',
    legal_basis_text: '1. A person subject to a decision taken with a sample system shall have the right to obtain an explanation (sample).', legal_basis_source: 'https://law.example.org/sample-act',
    summary: 'Sample: Article 7(1) of the sample act provides a right to obtain an explanation of a decision taken with a sample system. Its practical availability has not been assessed.',
    sources: [{ url: 'https://law.example.org/sample-act', title: 'Sample act — official text (sample)', publisher: 'Sample gazette', source_type: 'official_legal_text', role: 'establishes_status', ok: true }],
    links: [{ target_type: 'intel_records', target_id: 'SAMPLE-LAW-1', relation: 'HAS_LEGAL_BASIS', basis: 'shared_entity_and_name', state: 'proposed', note: 'Proposed by rule (two signals): the instrument number + the same official address (sample).', target_title: 'Sample law (sample)', target_public: false }] }),
  amrec('AM-0000SA03', { title: 'Sample ombuds — Complaint to an ombuds (sample)', state: 'published', country: 'GB', origin: 'manual', created_by_kind: 'person', published_at: day(3), mechanism_type: 'ombuds_complaint', institution_name: 'Sample ombuds',
    legal_basis_status: 'quoted', legal_basis_text: 'The ombuds may investigate a complaint about a public body (sample).', legal_basis_source: 'https://law.example.org/ombuds-act',
    practical_status: 'observed_in_use', practical_source: 'https://ombuds.example.org/annual-report-2025', use_status: 'stated', use_text: 'In 2025 the sample ombuds received 2,000 complaints (sample).',
    summary: 'Sample: the sample ombuds act provides a complaint route about public bodies; the ombuds’ annual report counts the complaints received in 2025.',
    sources: [{ url: 'https://law.example.org/ombuds-act', title: 'Sample ombuds act (sample)', publisher: 'Sample gazette', source_type: 'official_legal_text', role: 'establishes_status', ok: true },
      { url: 'https://ombuds.example.org/annual-report-2025', title: 'Annual report 2025 (sample)', publisher: 'Sample ombuds', source_type: 'annual_report', role: 'supporting', ok: true }] }),
];
const amCheck = (r) => {
  const req = AM_FIELDS.filter((f) => f.required === true && (r[f.name] == null || r[f.name] === '')).map((f) => f.label);
  const practiced = r.practical_status && r.practical_status !== 'not_assessed';
  return [
    { id: 'required', ok: !req.length, text: req.length ? `Required fields are empty: ${req.join(', ')}` : 'Every required field is filled in' },
    { id: 'not_advice', ok: true, text: 'The title and summary describe the mechanism; they do not address the reader or advise' },
    { id: 'legal_basis_checked', ok: r.legal_basis_status !== 'not_checked', text: r.legal_basis_status !== 'not_checked' ? 'The legal basis is recorded' : 'The legal basis has not been checked: quote the provision from the official text' },
    { id: 'practice_source', ok: !practiced || (!!r.practical_source && r.practical_source !== r.legal_basis_source), text: !practiced ? 'Practical availability not assessed (never assumed from the law)' : 'The practical availability has its own source' },
    { id: 'person', ok: true, text: 'Publication is by a person: the approval records your name' },
    { id: 'notes', ok: true, text: 'Shown publicly with the note: "A right in law is not evidence that it is available or effective in practice. This is not legal advice; for a specific situation, the official body concerned is the place to ask."' },
  ];
};
const DATASETS = {
  enforcement: { records, fields: FIELDS, check, label: 'Enforcement action', plural: 'Enforcement & Litigation', prefix: 'EN', name: 'AI Regulatory Enforcement & Litigation Tracker (sample data)', enums: { procedural_status: STATUS }, sourceTypes: SOURCE_TYPES, eventTypes: EVENT_TYPES, rules: RULES,
    official: ['official_decision', 'court_judgment', 'court_filing', 'authority_announcement', 'official_register', 'official_report'], prepareLabel: 'Link sources and create candidates from our data',
    sources: [{ source_id: 'sample-authority-feed', name: 'Sample authority: press releases (sample)', category: 'regulator', country: 'FR', collect: true, connector: 'rss', access: 'public' },
      { source_id: 'sample-court-portal', name: 'Sample court portal (sample)', category: 'court', country: 'NL', collect: false, connector: 'manual', access: 'public' },
      { source_id: 'sample-paid-database', name: 'Sample subscription database (sample)', category: 'company', country: null, collect: false, connector: 'manual', access: 'not_collected_paid', access_note: 'not collected: paid access' }],
    origins: [{ origin: 'seed:incident-map', n: 2 }, { origin: 'manual', n: 1 }], prepared: { sources: { total: 3 }, incident_map: { created: 0 }, law_and_standards: { created: 0 } } },
  procurement: { records: PR_RECORDS, fields: PR_FIELDS, check: prCheck, label: 'Procurement', plural: 'Procurement & Vendors', prefix: 'PR', name: 'AI Procurement & Vendor Database (sample data)', enums: { procurement_stage: STAGE }, sourceTypes: PR_SOURCE_TYPES, eventTypes: [],
    rules: [{ id: 'tender_not_award', text: 'A tender is not an award; an award is not a deployment; a supplier is not necessarily the developer of the model.' }],
    official: ['tender_notice', 'award_notice', 'contract_document', 'official_register'], prepareLabel: 'Link sources and propose related records',
    sources: [{ source_id: 'sample-tender-portal', name: 'Sample tender portal: search API (sample)', category: 'procurement_portal', country: 'EU', collect: true, connector: 'api_json', access: 'public' },
      { source_id: 'sample-free-account-api', name: 'Sample contract opportunities API (sample)', category: 'procurement_portal', country: 'US', collect: false, connector: 'api_json', access: 'free_registration', access_note: 'needs free account — owner creates' },
      { source_id: 'sample-paid-aggregator', name: 'Sample tender aggregator (sample)', category: 'company', country: null, collect: false, connector: 'manual', access: 'not_collected_paid', access_note: 'not collected: paid access' }],
    origins: [{ origin: 'collector:sample-tender-portal', n: 2 }, { origin: 'manual', n: 1 }], prepared: { sources: { total: 3 }, links: { systems: { proposed: 1 }, assessments: { proposed: 0 } }, created: 0 } },
  'impact-assessments': { records: IA_RECORDS, fields: IA_FIELDS, check: iaCheck, label: 'Impact assessment', plural: 'Impact Assessments', prefix: 'IA', name: 'AI Impact Assessment Registry (sample data)', enums: { completion_status: IA_COMPLETION, assessment_type: IA_TYPE },
    sourceTypes: IA_SOURCE_TYPES, eventTypes: [],
    rules: [{ id: 'not_proof', text: 'An assessment documents; it does not show that a system is lawful, safe or fair. Levels only as stated; a planned assessment is not a completed one.' }],
    official: ['assessment_document', 'official_register', 'authority_publication'], prepareLabel: 'Link sources, create candidates from the Algorithm Register and propose related records',
    sources: [{ source_id: 'sample-open-data-portal', name: 'Sample open-data portal: published assessments (sample)', category: 'register', country: 'CA', collect: true, connector: 'ckan', access: 'public' },
      { source_id: 'sample-algorithm-register', name: 'Sample algorithm register (sample)', category: 'register', country: 'NL', collect: false, connector: 'manual', access: 'public', access_note: 'read through the Algorithm Register' },
      { source_id: 'sample-paid-audit-database', name: 'Sample audit database (sample)', category: 'company', country: null, collect: false, connector: 'manual', access: 'not_collected_paid', access_note: 'not collected: paid access' }],
    origins: [{ origin: 'seed:algorithm-register', n: 2 }, { origin: 'manual', n: 1 }], prepared: { sources: { total: 3 }, algorithm_register: { created: 0, existing: 2 }, links: { register: { proposed: 0 } } } },
  evaluations: { records: EV_RECORDS, fields: EV_FIELDS, check: evCheck, label: 'Evaluation', plural: 'Evaluations', prefix: 'EV', name: 'AI System Evaluation & Audit Observatory (sample data)', enums: { evaluation_type: EV_TYPE, independence: EV_INDEP },
    sourceTypes: EV_SOURCE_TYPES, eventTypes: [],
    rules: [{ id: 'scope', text: 'A result applies only to the version, configuration and date tested. Nothing is inferred; who evaluated and independence only with a source; self-reports labelled.' }],
    official: ['evaluation_report', 'official_register', 'developer_publication'], prepareLabel: 'Link sources, create candidates from the Algorithm Register and propose related records',
    sources: [{ source_id: 'sample-institute-sitemap', name: 'Sample institute: published evaluations (sample)', category: 'government', country: 'GB', collect: true, connector: 'sitemap', access: 'public' },
      { source_id: 'sample-algorithm-register', name: 'Sample algorithm register (sample)', category: 'register', country: 'CA', collect: false, connector: 'manual', access: 'public', access_note: 'read through the Algorithm Register' },
      { source_id: 'sample-paid-benchmark-service', name: 'Sample benchmark subscription (sample)', category: 'company', country: null, collect: false, connector: 'manual', access: 'not_collected_paid', access_note: 'not collected: paid access' }],
    origins: [{ origin: 'seed:algorithm-register', n: 1 }, { origin: 'collector:sample-institute-sitemap', n: 1 }, { origin: 'manual', n: 1 }], prepared: { sources: { total: 3 }, algorithm_register: { created: 0, existing: 1 }, links: { register: { proposed: 0 }, impact_assessments: { proposed: 0 }, procurement: { proposed: 0 } } } },
  'standards-implementation': { records: ST_RECORDS, fields: ST_FIELDS, check: stCheck, label: 'Implementation record', plural: 'Standards Implementation', prefix: 'ST', name: 'Standards Implementation Tracker (sample data)', enums: { evidence_type: ST_TYPE, adoption_status: ST_STATUS },
    sourceTypes: ST_SOURCE_TYPES, eventTypes: [],
    rules: [{ id: 'not_adoption', text: 'A standard’s publication is not its adoption. Claims only with the body a source names; recognition in law only with the official reference; versions separate; never "complies".' }],
    official: ['official_journal', 'official_register', 'standards_body_publication'], prepareLabel: 'Link sources, write the catalogue of standard versions, create candidates from Official Journal acts and the Algorithm Register and propose related records',
    sources: [{ source_id: 'sample-commission-page', name: 'Sample commission page: links to official acts (sample)', category: 'government', country: 'EU', collect: true, connector: 'html_listing', access: 'public' },
      { source_id: 'sample-algorithm-register', name: 'Sample algorithm register (sample)', category: 'register', country: 'NL', collect: false, connector: 'manual', access: 'public', access_note: 'read through the Algorithm Register' },
      { source_id: 'sample-standards-store', name: 'Sample standards store: full texts (sample)', category: 'standards_body', country: null, collect: false, connector: 'manual', access: 'not_collected_paid', access_note: 'not collected: paid access' }],
    origins: [{ origin: 'seed:algorithm-register', n: 1 }, { origin: 'seed:official-journal', n: 1 }, { origin: 'manual', n: 1 }], prepared: { sources: { total: 3 }, catalogue: { created: 0, total: 3 }, official_journal: { created: 0, existing: 1 }, algorithm_register: { created: 0, existing: 1 }, links: { standards: { proposed: 0 }, laws: { proposed: 0 }, register: { proposed: 0 } } } },  accountability: { records: AM_RECORDS, fields: AM_FIELDS, check: amCheck, label: 'Mechanism', plural: 'Accountability & Remedy', prefix: 'AM', name: 'AI Accountability & Remedy Observatory (sample data)', enums: { mechanism_type: AM_TYPE, practical_status: AM_PRACTICAL },
    sourceTypes: AM_SOURCE_TYPES, eventTypes: [],
    rules: [{ id: 'law_not_practice', text: 'A right in law is not evidence that it is available or effective in practice: legal basis and practical availability each with its own source. Only as stated; use with its period; never legal advice.' }],
    official: ['official_legal_text', 'institution_page', 'annual_report'], prepareLabel: 'Link sources, create candidates from official institution pages, the Law & Standards Database and official legal texts, and propose related records',
    sources: [{ source_id: 'sample-official-texts', name: 'Sample publications office: official texts (sample)', category: 'gazette', country: 'EU', collect: true, connector: 'html_page', access: 'public' },
      { source_id: 'sample-authority-pages', name: 'Sample authority: complaint page (sample)', category: 'regulator', country: 'NL', collect: false, connector: 'manual', access: 'public' },
      { source_id: 'sample-legal-database', name: 'Sample legal database (sample)', category: 'company', country: null, collect: false, connector: 'manual', access: 'not_collected_paid', access_note: 'not collected: paid access' }],
    origins: [{ origin: 'seed:institution-page', n: 1 }, { origin: 'seed:legal-text', n: 1 }, { origin: 'manual', n: 1 }], prepared: { sources: { total: 3 }, institution_pages: { created: 0, existing: 1 }, law_and_standards: { created: 0 }, legal_texts: { created: 0, existing: 1 }, links: { laws: { proposed: 0 }, enforcement: { proposed: 0 }, incidents: { proposed: 0 } } } },
};
const fullOf = (ds, r) => ({ ...full(r), checklist: ds.check(r) });

export function observatoryDemo({ method, seg, q, body, me, can, ok, bad, log }) {
  if (seg[0] !== 'observatories') return null;
  if (!can('observatories')) return bad(403, 'not_allowed');
  const countsOf = (list) => list.reduce((a, r) => ({ ...a, [r.state]: (a[r.state] ?? 0) + 1 }), {});
  if (!seg[1]) return ok({ items: Object.entries(DATASETS).map(([slug, d]) => ({ dataset: slug, slug, label: d.label, plural: d.plural, prefix: d.prefix, name: d.name, status: 'in_development', listed_publicly: false, counts: countsOf(d.records) })) });
  const ds = DATASETS[seg[1]];
  if (!ds) return bad(404, 'not_found');
  const list = ds.records;
  const admin = me.role === 'admin';
  if (seg[2] === 'meta') return ok({ dataset: seg[1], slug: seg[1], label: ds.label, plural: ds.plural, all_fields: ds.fields, enums: ds.enums, source_types: ds.sourceTypes, event_types: ds.eventTypes,
    official_source_types: ds.official, rules: ds.rules, wording: 'draft', can: { prepare: admin, prepare_label: ds.prepareLabel, collect: admin }, sources: ds.sources });
  if (seg[2] === 'prepare' && method === 'POST') { if (!admin) return bad(403, 'not_allowed'); log('linked the sources (sample)'); return ok(ds.prepared); }
  if (seg[2] === 'collect' && method === 'POST') { if (!admin) return bad(403, 'not_allowed'); return ok({ sources: 1, queued: 1 }, 202); }
  if (seg[2] === 'entities') return ok({ items: [{ id: 'E-AUTH-0000000001', name: 'Sample authority', type: 'AUTH', country: 'FR', status: 'candidate' }, { id: 'E-CO-0000000002', name: 'Sample company A', type: 'CO', country: null, status: 'candidate' }] });
  if (seg[2] !== 'records') return bad(404, 'not_found');
  if (!seg[3]) {
    if (method === 'POST') { const id = `${ds.prefix}-0000SA${String(list.length + 1).padStart(2, '0')}`; list.unshift((seg[1] === 'procurement' ? prec : seg[1] === 'impact-assessments' ? iarec : seg[1] === 'evaluations' ? evrec : seg[1] === 'standards-implementation' ? strec : seg[1] === 'accountability' ? amrec : rec)(id, { ...body.fields, sources: body.sources ?? [], state: 'candidate', origin: 'manual', created_by_kind: 'person' })); log('created a candidate (sample)', id); return ok({ id, created: true }, 201); }
    let items = list.filter((r) => (q.state === 'open' ? ['candidate', 'in_review'].includes(r.state) : !q.state ? true : r.state === q.state));
    if (q.q) items = items.filter((r) => r.title.toLowerCase().includes(q.q.toLowerCase()));
    return ok({ total: items.length, page: 1, pageSize: 30, items: items.map((r) => ({ ...r, sources: r.sources.length })), counts: Object.entries(countsOf(list)).map(([state, n]) => ({ state, n })), origins: ds.origins });
  }
  const r = list.find((x) => x.id === seg[3]);
  if (!r) return bad(404, 'not_found');
  if (!seg[4] && method === 'GET') return ok(fullOf(ds, r));
  if (!seg[4] && method === 'PUT') { Object.assign(r, body.fields ?? {}); if (body.sources) r.sources = body.sources; if (body.links) r.links = body.links; log('edited a record (sample)', r.id); return ok(fullOf(ds, r)); }
  if (seg[4] === 'submit') { r.state = 'in_review'; return ok({ id: r.id, state: r.state }); }
  if (seg[4] === 'publish') {
    const items = ds.check(r);
    if (items.some((x) => !x.ok && !x.warn)) return bad(409, 'checklist_open', { open: items.filter((x) => !x.ok && !x.warn).map((x) => x.text) });
    if (items.some((x) => !x.ok && x.warn) && !body?.acknowledge) return bad(409, 'warnings_unacknowledged', { open: items.filter((x) => !x.ok && x.warn).map((x) => x.text) });
    r.state = 'published'; log('approved and published a record (sample)', r.id); return ok({ id: r.id, state: 'published' });
  }
  if (['reject', 'unpublish'].includes(seg[4])) { if (!body?.reason) return bad(400, 'reason_required'); r.state = seg[4] === 'reject' ? 'rejected' : 'unpublished'; return ok({ id: r.id, state: r.state }); }
  if (seg[4] === 'reopen') { r.state = 'in_review'; return ok({ id: r.id, state: r.state }); }
  if (seg[4] === 'preview') return ok({ id: r.id, title: r.title, preview: true, note: 'Sample preview' });
  return bad(404, 'not_found');
}
