// Demo backend for the observatories (M3.0) — the Enforcement & Litigation Tracker, the
// Impact Assessment Registry, the Evaluation Observatory, the Standards Implementation Tracker and the Accountability & Remedy Observatory workspaces with SAMPLE records only.
// Every name is generic ("Sample authority", "Sample company A"); no real organisation, person or enforcement case is
// named, and every record says "(sample)". Nothing is saved; reloading resets it.
import { newName } from './grouping.js';
import { WT_RECORDS, WT_FIELDS, WT_TYPE } from './demo-where-to-turn.js';
import { PP_RECORDS, PP_FIELDS, PP_KIND, PP_PORTAL } from './demo-public-procurement.js';
import { CT_RECORDS, CT_FIELDS, CT_STATUS, CT_TOPIC } from './demo-commitments.js';   // Commitments Tracker (sample promises, demo)   // Where to turn (sample routes, demo)
const V = (o) => Object.entries(o).map(([code, label]) => ({ code, label: Array.isArray(label) ? label[0] : label, definition: Array.isArray(label) ? label[1] : undefined }));
const STATUS = V({ investigation: ['Investigation', 'An authority has opened an investigation. Nothing has been decided. An investigation is not a finding of wrongdoing.'], complaint: ['Complaint or lawsuit filed', 'The claims are allegations that have not been proven.'],
  preliminary_finding: 'Preliminary finding', final_decision: 'Decision or judgment', under_appeal: 'Decision under appeal', overturned: 'Overturned or annulled', settled: ['Settled', 'A settlement is not a finding of wrongdoing.'], closed_without_finding: 'Closed without a finding' });
const FINDING = V({ none: 'No finding', preliminary_violation: 'Preliminary finding of a violation (not final)', violation: 'Violation found', no_violation: 'No violation found or claim rejected', not_stated: 'Decided; finding not stated in the sources' });
const ACTION = V({ regulatory: 'Regulatory or supervisory action', litigation: 'Court proceedings', other: 'Other proceedings' });
const SANCTION = V({ fine: 'Fine', order: 'Order to comply, stop or change', ban: 'Ban or suspension', warning: 'Warning', reprimand: 'Reprimand', damages: 'Damages or compensation', settlement_payment: 'Settlement payment', other: 'Other', none: 'No sanction' });
const APPEAL = V({ none_known: 'No appeal known', possible: 'Appeal still possible', lodged: 'Appeal lodged', decided: 'Appeal decided', not_applicable: 'Not applicable' });
const FINAL = V({ pending: 'Pending', final: 'Final', unknown: 'Not known' });
// A vocabulary is a list of { code, label, definition? } (as the API sends it); a { code: { label } } map written below is
// turned into that list (admin UX review, 2 Dec 2026: AI Models and Research Publications crashed on the map form).
const asVocab = (v) => (v == null || Array.isArray(v) ? v : Object.entries(v).map(([code, o]) => ({ code, ...(typeof o === 'string' ? { label: o } : o) })));
const F = (name, label, kind, table, extra = {}) => { const f = { name, label, kind, table, public: true, required: false, help: null, entity: null, vocab: null, filter: false, ...extra }; return { ...f, vocab: asVocab(f.vocab) }; };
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
  // Owner decision 17 (8 Dec 2026): a record the independent judges decided — published, not yet reviewed by a person,
  // with the decision and its reference, and one value a backfill added from the source (migration 388).
  rec('EN-0000SA04', { title: 'Sample data protection authority fines Sample company C (sample)', state: 'published', procedural_status: 'final_decision', finding: 'violation', final_status: 'final', action_type: 'regulatory', country: 'FR',
    authority_name: 'Sample data protection authority', respondent_name: 'Sample company C', status_as_of: '2026-10-02', decided_on: '2026-10-02', outcome: 'Sample: a fine and an order to stop the automated scoring.',
    summary: 'Sample: the sample authority fined the sample company for scoring customers with an automated system without a legal basis.', alleged_violation: 'Sample: automated scoring without a legal basis.',
    origin: 'research:deep-r2', created_by_kind: 'system', published_at: day(0), approval_basis: 'owner_decision', approval_decision: 'Owner decision 17 of 8 Dec 2026 (independent judges: publish, 2 of 2; sample reference)',
    sources: [{ url: 'https://dpa.example.org/decisions/4', title: 'Decision 4 (sample)', publisher: 'Sample data protection authority', source_type: 'official_decision', role: 'official_decision', ok: true, quote: 'Sample quotation.' }],
    field_provenance: [{ field: 'decided_on', label: 'Decided on', value: '2026-10-02', quote: 'Sample: decision of 2 October 2026', translation: null, source_url: 'https://dpa.example.org/decisions/4', archive_url: null,
      check_result: 'pass', checked_on: day(0).slice(0, 10), retrieved: day(1).slice(0, 10), version: 2, reviewed: false, review_label: 'not yet reviewed by a person', proxy_note: null, official_url: null }],
    extra_trail: [{ id: 2, at: day(0), actor: 'research import (sample)', actor_kind: 'system', action: 'published_by_owner_decision', fields: [{ field: 'state', from: 'candidate', to: 'published' }], note: 'Owner decision 17: the independent judges decided to publish (sample).' }] }),
];
const check = (r) => {
  const req = FIELDS.filter((f) => f.required === true && (r[f.name] == null || r[f.name] === '' || (Array.isArray(r[f.name]) && !r[f.name].length))).map((f) => f.label);
  const official = r.sources.some((s) => ['official_decision', 'court_judgment', 'court_filing', 'authority_announcement', 'official_register', 'official_report'].includes(s.source_type));
  const items = [
    { id: 'required', ok: !req.length, text: req.length ? `Required fields are empty: ${req.join(', ')}` : 'Every required field is filled in' },
    { id: 'official_source', ok: official, text: official ? 'Official source present' : 'No official source' },
    { id: 'status_source', ok: r.sources.some((s) => ['establishes_status', 'official_decision'].includes(s.role)), text: 'The procedural status has its source' },
    { id: 'reachable', ok: r.sources.some((s) => s.ok === true), warn: true, text: r.sources.some((s) => s.ok === true) ? 'A source is known to open' : 'No source is known to open (not checked yet)' },
    r.approval_basis === 'owner_decision' ? { id: 'person', ok: true, text: 'Published by an owner decision, recorded with its reference (not yet reviewed by a person)' } : { id: 'person', ok: true, text: 'Publication is by a person: the approval records your name' },
  ];
  if (['investigation', 'complaint'].includes(r.procedural_status)) items.push({ id: 'not_a_finding', ok: true, text: 'Shown publicly with the note: "Not decided. An investigation or a complaint is not a finding of wrongdoing."' });
  return items;
};
const full = (r) => ({ ...r, field_provenance: r.field_provenance ?? [], checklist: check(r), verification: [{ dimension: 'human_review', value: r.state === 'published' && r.approval_basis !== 'owner_decision' ? 'individually_reviewed' : 'not_reviewed', basis: r.approval_basis === 'owner_decision' ? 'owner decision, not yet reviewed by a person (sample)' : 'approval by a person (sample)' }],
  mentions: [], trail: [{ id: 1, at: r.created_at, actor: r.created_by_kind === 'system' ? 'enforcement seed (sample)' : 'Demo analyst A', actor_kind: r.created_by_kind, action: r.created_by_kind === 'system' ? 'seeded' : 'created', fields: [], note: 'Sample' }, ...(r.extra_trail ?? [])],
  versions: { versions: [] }, changes: [] });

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
    r.approval_basis === 'owner_decision' ? { id: 'person', ok: true, text: 'Published by an owner decision, recorded with its reference (not yet reviewed by a person)' } : { id: 'person', ok: true, text: 'Publication is by a person: the approval records your name' },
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
    r.approval_basis === 'owner_decision' ? { id: 'person', ok: true, text: 'Published by an owner decision, recorded with its reference (not yet reviewed by a person)' } : { id: 'person', ok: true, text: 'Publication is by a person: the approval records your name' },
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
    r.approval_basis === 'owner_decision' ? { id: 'person', ok: true, text: 'Published by an owner decision, recorded with its reference (not yet reviewed by a person)' } : { id: 'person', ok: true, text: 'Publication is by a person: the approval records your name' },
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
    r.approval_basis === 'owner_decision' ? { id: 'person', ok: true, text: 'Published by an owner decision, recorded with its reference (not yet reviewed by a person)' } : { id: 'person', ok: true, text: 'Publication is by a person: the approval records your name' },
    { id: 'notes', ok: true, text: 'Shown publicly with the note: "A right in law is not evidence that it is available or effective in practice. This is not legal advice; for a specific situation, the official body concerned is the place to ask."' },
  ];
};
const wtCheck = (r) => [
  { id: 'way_to_complain', ok: !!(r.complaint_page_url || (r.channel && r.channel !== 'not stated')), text: 'A way to complain is recorded (the complaint page or the channel)' },
  { id: 'legal_basis', ok: !!(r.legal_basis_law && r.legal_basis_quote), text: 'The law and its quoted words are recorded' },
  { id: 'check', ok: r.check_status === 'passed', text: r.check_status === 'passed' ? 'The independent check passed' : `The independent check: ${r.check_status ?? 'not recorded'} (held: for the independent judges)` },
];
const ppCheck = (r) => [
  { id: 'notice', ok: !!(r.notice_id && r.notice_url), text: 'The official notice is linked, with its id' },
  { id: 'why_ai', ok: !!r.why_ai_quote, text: 'The notice\'s own words show it is an AI or automated-decision system' },
  { id: 'check', ok: r.check_status === 'passed', text: r.check_status === 'passed' ? 'The independent check passed' : `The independent check: ${r.check_status ?? 'not recorded'} (held: for the independent judges)` },
];
const ctCheck = (r) => [
  { id: 'promise', ok: !!(r.promise_quote && r.instrument_url), text: 'The promise is quoted, with its instrument and official link' },
  { id: 'evidence', ok: ['not_yet_assessed', 'not_yet_due'].includes(r.assessed_status) || !!r.assessed_evidence_url, text: 'The status has its evidence (or none is needed)' },
  ...(r.assessed_status === 'not_kept' ? [{ id: 'not_kept', ok: !!r.not_kept_accepted_at, warn: true, text: r.not_kept_accepted_at ? '"Not kept" was accepted by the owner' : '"Not kept" not yet accepted (the independent judges decide, owner decision 17): shown as "not yet assessed" until then' }] : []),
  { id: 'check', ok: r.check_status === 'passed', text: r.check_status === 'passed' ? 'The independent check passed' : `The independent check: ${r.check_status ?? 'not recorded'} (held: for the independent judges)` },
];
const DATASETS = {
  'commitments-tracker': { records: CT_RECORDS, fields: CT_FIELDS, check: ctCheck, label: 'Promise', plural: 'Commitments Tracker', prefix: 'CT', name: 'Commitments Tracker (sample data)', enums: { status: CT_STATUS, assessed_status: CT_STATUS, topic: CT_TOPIC },
    sourceTypes: [{ code: 'instrument', label: 'The instrument itself (official page)' }, { code: 'organisation_document', label: 'The organisation\'s own document or page' }, { code: 'official_evaluation', label: 'Official evaluation' }, { code: 'regulator', label: 'Regulator\'s decision or finding' }], eventTypes: [],
    rules: [{ id: 'one_promise', text: 'One record is one single promise. "Not kept" needs a primary source and is shown only after it is accepted (the independent judges decide, owner decision 17); with no evidence, the status is "not yet assessed".' }],
    official: ['instrument', 'organisation_document', 'official_evaluation', 'regulator', 'official_record'], prepareLabel: 'Promises come from research runs (npm run commitments-tracker:import)', sources: [], origins: [{ origin: 'research:commitments-tracker', n: 4 }], prepared: { sources: { total: 0 } } },
  'public-procurement': { records: PP_RECORDS, fields: PP_FIELDS, check: ppCheck, label: 'Contract', plural: 'Public AI Procurement Database', prefix: 'PP', name: 'Public AI Procurement Database (sample data)', enums: { notice_kind: PP_KIND, portal: PP_PORTAL },
    sourceTypes: [{ code: 'official_notice', label: 'The official notice' }, { code: 'official_portal_record', label: 'Official portal record' }, { code: 'buyer_page', label: 'Page of the public buyer' }], eventTypes: [],
    rules: [{ id: 'one_notice', text: 'One record is one contract award or tender, as one official notice states it. It counts only when the notice itself describes an AI or automated-decision system.' }],
    official: ['official_notice', 'official_portal_record', 'buyer_page', 'official_register'], prepareLabel: 'Contracts come from research runs (npm run public-procurement:import)', sources: [], origins: [{ origin: 'research:public-procurement', n: 3 }], prepared: { sources: { total: 0 } } },
  'where-to-turn': { records: WT_RECORDS, fields: WT_FIELDS, check: wtCheck, label: 'Route', plural: 'Where to turn', prefix: 'WT', name: 'Where to turn (sample data)', enums: { authority_type: WT_TYPE },
    sourceTypes: [{ code: 'authority_page', label: 'Official page of the authority' }, { code: 'legal_text', label: 'Official text of the law' }, { code: 'official_guidance', label: 'Official guidance' }], eventTypes: [],
    rules: [{ id: 'one_route', text: 'One route: one country, one kind of decision, one authority. Every field keeps its source\'s words, or reads "not stated".' }],
    official: ['authority_page', 'legal_text', 'official_guidance', 'official_register'], prepareLabel: 'Routes come from research runs (npm run where-to-turn:import)', sources: [], origins: [{ origin: 'research:where-to-turn', n: 3 }], prepared: { sources: { total: 0 } } },
  enforcement: { records, fields: FIELDS, check, label: 'Enforcement action', plural: 'Enforcement & Litigation', prefix: 'EN', name: `${newName('enforcement')} (sample data)`, enums: { procedural_status: STATUS }, sourceTypes: SOURCE_TYPES, eventTypes: EVENT_TYPES, rules: RULES,
    official: ['official_decision', 'court_judgment', 'court_filing', 'authority_announcement', 'official_register', 'official_report'], prepareLabel: 'Link sources and create candidates from our data',
    sources: [{ source_id: 'sample-authority-feed', name: 'Sample authority: press releases (sample)', category: 'regulator', country: 'FR', collect: true, connector: 'rss', access: 'public' },
      { source_id: 'sample-court-portal', name: 'Sample court portal (sample)', category: 'court', country: 'NL', collect: false, connector: 'manual', access: 'public' },
      { source_id: 'sample-paid-database', name: 'Sample subscription database (sample)', category: 'company', country: null, collect: false, connector: 'manual', access: 'not_collected_paid', access_note: 'not collected: paid access' }],
    origins: [{ origin: 'seed:incident-map', n: 2 }, { origin: 'manual', n: 1 }], prepared: { sources: { total: 3 }, incident_map: { created: 0 }, law_and_standards: { created: 0 } } },
  'impact-assessments': { records: IA_RECORDS, fields: IA_FIELDS, check: iaCheck, label: 'Impact assessment', plural: 'Impact assessments', prefix: 'IA', name: `${newName('impact-assessments')} (sample data)`, enums: { completion_status: IA_COMPLETION, assessment_type: IA_TYPE },
    sourceTypes: IA_SOURCE_TYPES, eventTypes: [],
    rules: [{ id: 'not_proof', text: 'An assessment documents; it does not show that a system is lawful, safe or fair. Levels only as stated; a planned assessment is not a completed one.' }],
    official: ['assessment_document', 'official_register', 'authority_publication'], prepareLabel: 'Link sources, create candidates from the Algorithm Register and propose related records',
    sources: [{ source_id: 'sample-open-data-portal', name: 'Sample open-data portal: published assessments (sample)', category: 'register', country: 'CA', collect: true, connector: 'ckan', access: 'public' },
      { source_id: 'sample-algorithm-register', name: 'Sample algorithm register (sample)', category: 'register', country: 'NL', collect: false, connector: 'manual', access: 'public', access_note: 'read through the Algorithm Register' },
      { source_id: 'sample-paid-audit-database', name: 'Sample audit database (sample)', category: 'company', country: null, collect: false, connector: 'manual', access: 'not_collected_paid', access_note: 'not collected: paid access' }],
    origins: [{ origin: 'seed:algorithm-register', n: 2 }, { origin: 'manual', n: 1 }], prepared: { sources: { total: 3 }, algorithm_register: { created: 0, existing: 2 }, links: { register: { proposed: 0 } } } },
  evaluations: { records: EV_RECORDS, fields: EV_FIELDS, check: evCheck, label: 'Evaluation', plural: 'Evaluations', prefix: 'EV', name: `${newName('evaluations')} (sample data)`, enums: { evaluation_type: EV_TYPE, independence: EV_INDEP },
    sourceTypes: EV_SOURCE_TYPES, eventTypes: [],
    rules: [{ id: 'scope', text: 'A result applies only to the version, configuration and date tested. Nothing is inferred; who evaluated and independence only with a source; self-reports labelled.' }],
    official: ['evaluation_report', 'official_register', 'developer_publication'], prepareLabel: 'Link sources, create candidates from the Algorithm Register and propose related records',
    sources: [{ source_id: 'sample-institute-sitemap', name: 'Sample institute: published evaluations (sample)', category: 'government', country: 'GB', collect: true, connector: 'sitemap', access: 'public' },
      { source_id: 'sample-algorithm-register', name: 'Sample algorithm register (sample)', category: 'register', country: 'CA', collect: false, connector: 'manual', access: 'public', access_note: 'read through the Algorithm Register' },
      { source_id: 'sample-paid-benchmark-service', name: 'Sample benchmark subscription (sample)', category: 'company', country: null, collect: false, connector: 'manual', access: 'not_collected_paid', access_note: 'not collected: paid access' }],
    origins: [{ origin: 'seed:algorithm-register', n: 1 }, { origin: 'collector:sample-institute-sitemap', n: 1 }, { origin: 'manual', n: 1 }], prepared: { sources: { total: 3 }, algorithm_register: { created: 0, existing: 1 }, links: { register: { proposed: 0 }, impact_assessments: { proposed: 0 }, procurement: { proposed: 0 } } } },
  'standards-implementation': { records: ST_RECORDS, fields: ST_FIELDS, check: stCheck, label: 'Implementation record', plural: 'Standards implementation', prefix: 'ST', name: `${newName('standards-implementation')} (sample data)`, enums: { evidence_type: ST_TYPE, adoption_status: ST_STATUS },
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
  // aipolicy 2.0 Pillar 2: the two record datasets of the observatories (docs/OBSERVATORIES.md). Sample definitions and NO
  // sample records: the real ones are candidates from the monthly collection (OpenAlex, arXiv listings, developers' sources).
  'ai-models': { records: [], fields: [F('title', 'Title', 'text', 'common', { required: true }), F('model_name', 'Model name', 'text', 'specific', { required: true }), F('developer_name', 'Developer', 'text', 'specific', { required: true }),
      F('announced_on', 'Announced', 'date', 'specific', { required: true }), F('weights_access', 'Weights', 'enum', 'specific', { vocab: { open_weights: { label: 'Open weights' }, closed_weights: { label: 'Closed weights' }, not_stated: { label: 'Not stated' } }, required: true, filter: true }),
      F('benchmark_results', 'Benchmark results (as stated)', 'list', 'specific', { help: 'One per line: "benchmark — setting — result", exactly as the source states it.' })],
    check: () => [], label: 'AI model', plural: 'AI Models', prefix: 'MD', name: 'AI Models (sample definition, no sample records)', enums: {}, sourceTypes: { model_card: { label: 'Model card' }, developer_announcement: { label: 'Announcement by the developer' } }, eventTypes: [],
    rules: [{ id: 'stated', text: 'DRAFT — Capabilities, benchmark results and risks only as a source states them, each with that source; never ranked.' }],
    official: ['model_card', 'developer_announcement', 'technical_report', 'model_repository', 'official_evaluation'], prepareLabel: 'Link the sources (collection runs inside the monthly update)',
    sources: [{ source_id: 'sample-developer-newsroom', name: 'Sample developer newsroom (sample)', category: 'company', country: 'US', collect: true, connector: 'rss', access: 'public' },
      { source_id: 'sample-model-tracker', name: 'Sample paid model tracker (sample)', category: 'company', country: null, collect: false, connector: 'manual', access: 'not_collected_paid', access_note: 'not collected: paid access' }],
    origins: [], prepared: { sources: { total: 2 } } },
  'research-publications': { records: [], fields: [F('title', 'Title (as published)', 'text', 'common', { required: true }), F('authors', 'Authors (in the published order)', 'list', 'specific', { required: true }),
      F('publication_type', 'Type of publication', 'enum', 'specific', { vocab: { preprint: { label: 'Preprint' }, journal_article: { label: 'Journal article' }, conference_paper: { label: 'Conference paper' } }, required: true, filter: true }),
      F('published_on', 'Published', 'date', 'specific', { required: true }), F('doi', 'DOI', 'text', 'specific'), F('arxiv_id', 'arXiv identifier', 'text', 'specific'), F('topics', 'Topics (observatories)', 'list', 'specific')],
    check: () => [], label: 'Research publication', plural: 'Research Publications', prefix: 'RP', name: 'Research Publications (sample definition, no sample records)', enums: {}, sourceTypes: { repository_record: { label: 'Repository record' }, publisher_record: { label: 'Publisher record (DOI)' } }, eventTypes: [],
    rules: [{ id: 'as_published', text: 'DRAFT — Bibliographic metadata as published; the abstract only where its licence allows; topics by written rules or a person.' }],
    official: ['repository_record', 'publisher_record', 'institution_page'], prepareLabel: 'Link the sources (collection runs inside the monthly update)',
    sources: [{ source_id: 'sample-bibliographic-index', name: 'Sample free bibliographic index (sample)', category: 'research', country: null, collect: true, connector: 'api_json', access: 'public' }],
    origins: [], prepared: { sources: { total: 1 } } },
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
    if (method === 'POST') { const id = `${ds.prefix}-0000SA${String(list.length + 1).padStart(2, '0')}`; list.unshift((seg[1] === 'impact-assessments' ? iarec : seg[1] === 'evaluations' ? evrec : seg[1] === 'standards-implementation' ? strec : seg[1] === 'accountability' ? amrec : rec)(id, { ...body.fields, sources: body.sources ?? [], state: 'candidate', origin: 'manual', created_by_kind: 'person' })); log('created a candidate (sample)', id); return ok({ id, created: true }, 201); }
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
