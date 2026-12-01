// AI Regulatory Enforcement & Litigation Tracker (brief §4.8; M3.1; docs/ENFORCEMENT.md) — the first observatory built
// on the shared scaffold (src/modules/observatory). This file is configuration: vocabularies, fields, the dataset's own
// checklist items and the rule that derives what follows from the procedural status.
//
// THE RULE, in code and on every screen: an investigation is never a finding of wrongdoing. The procedural status says
// how far the matter has got; the finding says what a deciding body found. Where no body has decided (investigation,
// complaint), where the matter was settled, closed without a finding or the decision was overturned, the finding is
// "none" — set by `normalise` and enforced by the database (migration 067, enf_no_finding_without_decision).
// The texts that the public will read are DRAFTS until the owner approves them (methodology.wording = 'draft').
import { defineObservatory } from '../../observatory/registry.js';
import type { CheckItem, FieldDef, FullRecord, VocabMap } from '../../observatory/types.js';
import { INITIAL_COLLECTION_BASIS } from '../review-basis.js';

export const PROCEDURAL_STATUS: VocabMap = {
  investigation: { label: 'Investigation', definition: 'An authority has opened an investigation or an inquiry, or announced that it is examining the matter. Nothing has been decided. An investigation is not a finding of wrongdoing.' },
  complaint: { label: 'Complaint or lawsuit filed', definition: 'A complaint has been lodged with an authority, or a case has been filed in court. The claims are allegations that have not been proven.' },
  preliminary_finding: { label: 'Preliminary finding', definition: 'An authority has set out a preliminary view (for example a statement of objections or a notice of intent). It is not a final decision, and the respondent can answer it.' },
  final_decision: { label: 'Decision or judgment', definition: 'An authority or a court has decided the matter, and the sources show no pending appeal at the date stated.' },
  under_appeal: { label: 'Decision under appeal', definition: 'A decision or judgment has been given and is being challenged. It may be changed or set aside.' },
  overturned: { label: 'Overturned or annulled', definition: 'An earlier decision was set aside by a court or a higher authority, and no later ruling has restored it.' },
  settled: { label: 'Settled', definition: 'The matter was settled. A settlement is not a finding of wrongdoing.' },
  closed_without_finding: { label: 'Closed without a finding', definition: 'The authority or court closed the matter without deciding whether there was a violation.' },
};
/** Statuses in which no deciding body has found anything: the finding is always "none". */
export const NO_FINDING = ['investigation', 'complaint', 'settled', 'closed_without_finding', 'overturned'];
/** Statuses that are not final: the respondent's position is required, as for pending litigation on the site. */
export const NOT_FINAL = ['investigation', 'complaint', 'preliminary_finding', 'under_appeal'];
/** Statuses with a decision date. */
export const DECIDED = ['final_decision', 'under_appeal', 'overturned', 'settled', 'closed_without_finding'];

export const FINDING: VocabMap = {
  none: { label: 'No finding', definition: 'No deciding body has found a violation or its absence (an investigation, a complaint, a settlement, a closure without a finding, or an overturned decision).' },
  preliminary_violation: { label: 'Preliminary finding of a violation (not final)', definition: 'An authority has said, provisionally, that it considers there was a violation. The respondent can answer; nothing is final.' },
  violation: { label: 'Violation found', definition: 'The deciding body found a violation of the law cited.' },
  no_violation: { label: 'No violation found or claim rejected', definition: 'The deciding body found no violation, or rejected the claim.' },
  not_stated: { label: 'Decided; finding not stated in the sources', definition: 'The matter was decided, but the sources consulted do not state whether a violation was found.' },
};
/** The findings each status allows (the database constraint of migration 067, in code). */
export const FINDINGS_ALLOWED: Record<string, string[]> = {
  investigation: ['none'], complaint: ['none'], settled: ['none'], closed_without_finding: ['none'], overturned: ['none'],
  preliminary_finding: ['none', 'preliminary_violation', 'no_violation'], final_decision: ['violation', 'no_violation', 'not_stated'], under_appeal: ['violation', 'no_violation', 'not_stated'],
};
export const ACTION_TYPE: VocabMap = {
  regulatory: { label: 'Regulatory or supervisory action', definition: 'An action by a regulator, a data protection authority, an equality body, a competition or consumer authority.' },
  litigation: { label: 'Court proceedings', definition: 'A case before a court or tribunal.' },
  other: { label: 'Other proceedings', definition: 'An inquiry, an ombudsman procedure or another formal proceeding.' },
};
export const SANCTION_TYPE: VocabMap = {
  fine: { label: 'Fine' }, order: { label: 'Order to comply, stop or change' }, ban: { label: 'Ban or suspension' }, warning: { label: 'Warning' }, reprimand: { label: 'Reprimand' },
  damages: { label: 'Damages or compensation' }, settlement_payment: { label: 'Settlement payment' }, other: { label: 'Other sanction or measure' }, none: { label: 'No sanction' },
};
export const APPEAL_STATUS: VocabMap = {
  none_known: { label: 'No appeal known' }, possible: { label: 'Appeal still possible' }, lodged: { label: 'Appeal lodged' }, decided: { label: 'Appeal decided' }, not_applicable: { label: 'Not applicable' },
};
export const FINAL_STATUS: VocabMap = {
  pending: { label: 'Pending', definition: 'The matter is not finally decided.' }, final: { label: 'Final', definition: 'As far as the sources show, the matter is finally decided.' },
  unknown: { label: 'Not known', definition: 'The sources consulted do not show whether the matter is final.' },
};
export const SOURCE_TYPES: VocabMap = {
  official_decision: { label: 'Decision of the authority' }, court_judgment: { label: 'Court judgment or order' }, court_filing: { label: 'Court filing (complaint, petition)' },
  authority_announcement: { label: 'Announcement of the authority or court' }, official_register: { label: 'Official register or case database' }, official_report: { label: 'Official report' },
  respondent_statement: { label: 'Statement by the respondent' }, press: { label: 'Press' }, ngo_report: { label: 'Civil-society report' }, research: { label: 'Research' }, other: { label: 'Other' },
};
export const OFFICIAL_SOURCE_TYPES = ['official_decision', 'court_judgment', 'court_filing', 'authority_announcement', 'official_register', 'official_report'];
export const EVENT_TYPES: VocabMap = {
  opened: { label: 'Investigation opened' }, complaint_filed: { label: 'Complaint or lawsuit filed' }, preliminary_finding: { label: 'Preliminary finding' }, hearing: { label: 'Hearing' },
  decision: { label: 'Decision or judgment' }, appeal_lodged: { label: 'Appeal lodged' }, appeal_decided: { label: 'Appeal decided' }, settlement: { label: 'Settlement' }, closed: { label: 'Closed' }, other: { label: 'Other step' },
};

const status = (r: Record<string, any>) => r.procedural_status as string | null;
const FIELDS: FieldDef[] = [
  { name: 'title', label: 'Title', kind: 'text', table: 'common', required: true, max: 300, help: 'Names the action: the authority or court, the respondent, the subject.' },
  { name: 'summary', label: 'Summary', kind: 'longtext', table: 'common', required: true, max: 6000, help: 'About the legal action in our own words, neutral; an allegation is written as an allegation.' },
  { name: 'country', label: 'Country', kind: 'country', table: 'common', required: true, filter: true },
  { name: 'other_countries', label: 'Other countries concerned', kind: 'countries', table: 'common' },
  { name: 'jurisdiction', label: 'Jurisdiction (narrower than the country)', kind: 'text', table: 'common', max: 200 },
  { name: 'date_key', label: 'Main date', kind: 'date', table: 'common', help: 'Set from the decision date, else the opening date.' },
  { name: 'action_type', label: 'Type of action', kind: 'enum', table: 'specific', vocab: ACTION_TYPE, required: true, filter: true, facet: true },
  { name: 'procedural_status', label: 'Procedural status', kind: 'enum', table: 'specific', vocab: PROCEDURAL_STATUS, required: true, filter: true, facet: true },
  { name: 'finding', label: 'Finding', kind: 'enum', table: 'specific', vocab: FINDING, required: true, filter: true, facet: true, help: 'Set automatically where no body has decided.' },
  { name: 'authority_name', label: 'Authority or court', kind: 'text', table: 'specific', required: true, max: 300 },
  { name: 'authority_entity_id', label: 'Authority (entity)', kind: 'entity', table: 'specific', entity: { role: 'authority', types: ['AUTH', 'INST', 'DEPT', 'ORG'], nameField: 'authority_name' } },
  { name: 'respondent_name', label: 'Respondent', kind: 'text', table: 'specific', required: true, max: 300 },
  { name: 'respondent_entity_id', label: 'Respondent (entity)', kind: 'entity', table: 'specific', entity: { role: 'respondent', types: ['CO', 'ORG', 'AUTH', 'INST', 'DEPT'], nameField: 'respondent_name' } },
  { name: 'ai_system_name', label: 'AI system', kind: 'text', table: 'specific', max: 300 },
  { name: 'ai_system_entity_id', label: 'AI system (entity)', kind: 'entity', table: 'specific', entity: { role: 'ai_system', types: ['SYS', 'MOD'], nameField: 'ai_system_name' } },
  { name: 'legal_frameworks', label: 'Legal framework', kind: 'list', table: 'specific', help: 'As the decision cites it, e.g. "GDPR Art. 22".' },
  { name: 'legal_framework_entity_ids', label: 'Legal framework (entities)', kind: 'list', table: 'specific', public: false },
  { name: 'alleged_violation', label: 'Alleged violation', kind: 'longtext', table: 'specific', required: true, max: 4000 },
  { name: 'opened_on', label: 'Opened', kind: 'date', table: 'specific' },
  { name: 'decided_on', label: 'Decided', kind: 'date', table: 'specific', visibility: { subset: "x.procedural_status IN ('final_decision', 'under_appeal', 'overturned', 'settled', 'closed_without_finding')", label: 'with a decision (decided, under appeal, overturned, settled or closed)' }, required: (r) => DECIDED.includes(status(r) ?? '') },
  { name: 'status_as_of', label: 'Status as of', kind: 'date', table: 'specific', required: true, help: 'The date on which a source last confirmed the procedural status.' },
  { name: 'outcome', label: 'Outcome', kind: 'longtext', table: 'specific', visibility: { subset: "x.procedural_status IN ('final_decision', 'under_appeal', 'overturned', 'settled', 'closed_without_finding')", label: 'with a decision (decided, under appeal, overturned, settled or closed)' }, max: 4000, required: (r) => DECIDED.includes(status(r) ?? '') || status(r) === 'preliminary_finding' },
  { name: 'sanction_type', label: 'Sanction or measure', kind: 'enum', table: 'specific', visibility: { subset: "x.procedural_status IN ('final_decision', 'under_appeal', 'overturned', 'settled', 'closed_without_finding')", label: 'with a decision (decided, under appeal, overturned, settled or closed)' }, vocab: SANCTION_TYPE, filter: true, facet: true },
  { name: 'sanction_amount', label: 'Amount', kind: 'number', table: 'specific', visibility: { subset: "x.procedural_status IN ('final_decision', 'under_appeal', 'overturned', 'settled', 'closed_without_finding')", label: 'with a decision (decided, under appeal, overturned, settled or closed)' } },
  { name: 'sanction_currency', label: 'Currency', kind: 'currency', table: 'specific', visibility: { subset: "x.procedural_status IN ('final_decision', 'under_appeal', 'overturned', 'settled', 'closed_without_finding')", label: 'with a decision (decided, under appeal, overturned, settled or closed)' }, required: (r) => r.sanction_amount != null },
  { name: 'remedy', label: 'Remedy', kind: 'longtext', table: 'specific', visibility: { subset: "x.procedural_status IN ('final_decision', 'under_appeal', 'overturned', 'settled', 'closed_without_finding')", label: 'with a decision (decided, under appeal, overturned, settled or closed)' }, max: 4000 },
  { name: 'appeal_status', label: 'Appeal', kind: 'enum', table: 'specific', visibility: { subset: "x.procedural_status IN ('final_decision', 'under_appeal', 'overturned', 'settled', 'closed_without_finding')", label: 'with a decision (decided, under appeal, overturned, settled or closed)' }, vocab: APPEAL_STATUS, required: (r) => DECIDED.includes(status(r) ?? '') },
  { name: 'appeal_note', label: 'Appeal (details)', kind: 'text', table: 'specific', visibility: { subset: "x.procedural_status IN ('final_decision', 'under_appeal', 'overturned', 'settled', 'closed_without_finding')", label: 'with a decision (decided, under appeal, overturned, settled or closed)' }, max: 1000 },
  { name: 'final_status', label: 'Final status', kind: 'enum', table: 'specific', visibility: { subset: "x.procedural_status IN ('final_decision', 'under_appeal', 'overturned', 'settled', 'closed_without_finding')", label: 'with a decision (decided, under appeal, overturned, settled or closed)' }, vocab: FINAL_STATUS, required: true, filter: true },
  { name: 'official_decision_url', label: 'Official decision', kind: 'url', table: 'specific', visibility: 'identity' },
  { name: 'case_reference', label: 'Case or decision number', kind: 'text', table: 'specific', visibility: 'identity', max: 300 },
  { name: 'respondent_position', label: 'Position of the respondent', kind: 'longtext', table: 'specific', visibility: { subset: "x.procedural_status IN ('investigation', 'complaint', 'preliminary_finding', 'under_appeal')", label: 'not final (investigation, complaint, preliminary finding, under appeal)' }, max: 4000, required: (r) => NOT_FINAL.includes(status(r) ?? ''),
    help: 'While nothing is final: what the respondent said, or "No public statement found in the sources consulted".' },
];

/** Words that state a finding. In a record that is not decided they may present an allegation as a fact. */
const FINDING_WORDS = /\b(was fined|fined|violated|breached|broke the law|found guilty|convicted|unlawful(ly)?|illegal(ly)?|penali[sz]ed|sanctioned)\b/i;

function checklist(r: FullRecord): CheckItem[] {
  const s = status(r);
  const allowed = s ? FINDINGS_ALLOWED[s] ?? [] : [];
  const statusSource = r.sources.some((x) => x.role === 'establishes_status' || x.role === 'official_decision');
  const items: CheckItem[] = [
    { id: 'status_source', ok: statusSource, blocking: true, text: statusSource ? 'The procedural status has its source' : 'No source is marked as establishing the procedural status',
      hint: 'Mark the decision, judgment, filing or the authority’s announcement as "establishes the status" (or "official decision").' },
    { id: 'finding_rule', ok: !s || !r.finding || allowed.includes(r.finding), blocking: true,
      text: !s || !r.finding || allowed.includes(r.finding) ? 'The finding agrees with the procedural status' : `An investigation is never a finding of wrongdoing: the status "${PROCEDURAL_STATUS[s]?.label ?? s}" allows only: ${allowed.map((f) => FINDING[f]?.label).join(', ')}` },
    { id: 'sanction', ok: r.sanction_amount == null || ['final_decision', 'under_appeal', 'settled'].includes(s ?? ''), blocking: true,
      text: r.sanction_amount == null || ['final_decision', 'under_appeal', 'settled'].includes(s ?? '') ? 'No sanction is shown for a matter that was not decided' : 'An amount is recorded although nothing was decided (a proposed or annulled amount belongs in the outcome text)' },
  ];
  // "Decision or judgment" is defined as decided with no pending appeal: a lodged appeal means "under appeal".
  if (s === 'final_decision' && r.appeal_status === 'lodged') items.push({ id: 'appeal_pending', ok: false, blocking: true, text: 'An appeal is recorded as lodged, but the status is "Decision or judgment" (no pending appeal)',
    hint: 'Set the procedural status to "under appeal", or correct the appeal field.' });
  if (s && DECIDED.includes(s) && !r.official_decision_url) items.push({ id: 'official_decision', ok: false, warn: true, text: 'The address of the official decision is not recorded', hint: 'Add it when the decision is published; otherwise say in the outcome where it can be found.' });
  if (s && NOT_FINAL.includes(s) && s !== 'under_appeal' && FINDING_WORDS.test(`${r.title} ${r.summary}`) && !/\balleg/i.test(`${r.title} ${r.summary}`))
    items.push({ id: 'wording', ok: false, warn: true, text: 'The title or summary uses words that state a finding (e.g. "fined", "violated") although nothing has been decided', hint: 'Write the allegation as an allegation.' });
  // A decision under appeal has been decided and is not final: its public note says so (persona review 2, D2, 1 Dec 2026).
  if (s === 'under_appeal') items.push({ id: 'under_appeal', ok: true, text: 'Shown publicly with the note: "Decided, under appeal. The decision is not final."' });
  else if (s && NOT_FINAL.includes(s)) items.push({ id: 'not_a_finding', ok: true, text: 'Shown publicly with the note: "Not decided. An investigation or a complaint is not a finding of wrongdoing."' });
  return items;
}

/** What follows from the procedural status by rule (applied before every write). */
function normalise(r: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  const s = status(r);
  if (s && NO_FINDING.includes(s)) out.finding = 'none';
  else if (s && r.finding && FINDINGS_ALLOWED[s] && !FINDINGS_ALLOWED[s]!.includes(r.finding)) out.finding = null;   // a person chooses again
  if (s && NOT_FINAL.includes(s)) out.final_status = 'pending';
  if (r.decided_on || r.opened_on) out.date_key = r.decided_on ?? r.opened_on;
  return out;
}

export const ENFORCEMENT = defineObservatory({
  dataset: 'enforcement', recordType: 'enf_actions', prefix: 'EN', label: 'Enforcement action', plural: 'Enforcement & Litigation', apiPath: '/v1/enforcement', slug: 'enforcement', area: 'observatories',
  fields: FIELDS, sourceTypes: SOURCE_TYPES, officialSourceTypes: OFFICIAL_SOURCE_TYPES, eventTypes: EVENT_TYPES, statusField: 'procedural_status',
  checklist, normalise,
  searchText: (r) => [r.authority_name, r.respondent_name, r.ai_system_name, ...(r.legal_frameworks ?? []), r.case_reference, r.alleged_violation, r.outcome].filter(Boolean).join(' '),
  card: (r) => ({ procedural_status: r.procedural_status ?? null, status_label: PROCEDURAL_STATUS[r.procedural_status]?.label ?? null, finding: r.finding ?? null,
    authority: r.authority_name ?? null, respondent: r.respondent_name ?? null, not_a_finding: NOT_FINAL.includes(r.procedural_status) }),
  keywords: ['artificial intelligence', 'AI', 'A.I.', 'algorithm', 'algorithmic', 'automated decision', 'automated processing', 'automated individual decision', 'profiling', 'machine learning',
    'facial recognition', 'biometric', 'chatbot', 'generative', 'large language model', 'LLM', 'ChatGPT', 'deepfake', 'scoring', 'recommender', 'intelligence artificielle', 'algorithme',
    'künstliche Intelligenz', 'KI', 'Algorithmus', 'inteligencia artificial', 'algoritmo', 'intelligenza artificiale', 'kunstmatige intelligentie'],
  staleAfterDays: 183,
  sorts: { decided: 'x.decided_on', opened: 'x.opened_on', status: 'x.procedural_status', authority: 'lower(x.authority_name)', sanction: 'x.sanction_amount' },
  methodology: {
    wording: 'approved',   // owner's instruction of 18 Nov 2026, evening (DECISIONS.md, Procurement decisions, item 1)
    rules: [
      { id: 'not_a_finding', text: 'An investigation is never a finding of wrongdoing. The procedural status says how far a matter has got; the finding says what a deciding body found. Where no body has decided, the finding is "No finding".' },
      { id: 'sanction', text: 'An amount is shown as a sanction only where an authority or a court decided it, or a settlement was paid. A proposed or annulled amount is told in the outcome text, never as a figure.' },
      { id: 'position', text: 'While a matter is not final, the record gives the respondent’s position, or says that no public statement was found in the sources consulted.' },
      { id: 'sources', text: 'Every record cites at least one official source: the decision, the judgment, the filing or the authority’s own publication.' },
      { id: 'review', text: 'Every record is checked against its sources before it is published. Nothing is published automatically, and no AI publishes anything.' },
      { id: 'review_basis', wording: 'draft', text: INITIAL_COLLECTION_BASIS },
      { id: 'separate', text: 'The tracker is related to, but separate from, the AI Incident Map: a record is about the legal action, and links to an Incident Map case where both rest on the same source.' },
    ],
    limitations: ['It is not a complete list. It contains the actions we could trace to official sources we opened and read.',
      'A country with more records is not necessarily a country with more enforcement: it may publish more of its decisions.'],
  },
});
