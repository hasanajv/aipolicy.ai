// AI Procurement & Vendor Database (brief §4.6; M3.5; docs/PROCUREMENT.md) — the second observatory on the shared
// scaffold (src/modules/observatory). This file is configuration: vocabularies, fields, the dataset's own checklist
// items and the values that follow by rule.
//
// THE RULES, in code, on every screen and in the database (migration 075):
//   * A tender is not an award. Supplier, award date, contract status, contract id and an awarded value exist only for a
//     record whose sources show an award (procurement_stage 'award' or 'contract').
//   * An award is not a deployment. deployment_status is 'not_evidenced' unless a person records the source that states
//     the system is in use; nothing derives it from an award or a contract status.
//   * A supplier is not the model developer. Separate fields; the developer needs its own source; nothing copies one
//     into the other. No field implies another.
//   * A value only with its currency, its kind and its source.
//   * Disclosed clauses (human oversight, audit rights, transparency, data protection, accountability): the text as
//     published with its source, or "not disclosed" in the documents consulted. Never inferred; collectors never set them.
// The texts that the public will read are DRAFTS until the owner approves them (methodology.wording = 'draft').
import { defineObservatory } from '../../observatory/registry.js';
import type { CheckItem, FieldDef, FullRecord, VocabMap } from '../../observatory/types.js';

export const STAGE: VocabMap = {
  planning: { label: 'Planned (prior information)', definition: 'The authority has announced that it intends to buy. No tender has been published yet, and nothing has been awarded.' },
  tender: { label: 'Tender', definition: 'A call for tenders or a request for offers has been published. A tender is not an award: no supplier has been chosen.' },
  award: { label: 'Award', definition: 'The authority has published that it awarded the contract to a supplier. An award is not a deployment: it does not show that a system is in use.' },
  contract: { label: 'Contract', definition: 'A contract has been signed or published. A contract is not a deployment: it does not show that a system is in use.' },
};
export const AWARD_STAGES = ['award', 'contract'];
export const TENDER_STATUS: VocabMap = {
  planned: { label: 'Planned' }, active: { label: 'Open for tenders' }, complete: { label: 'Tender closed', definition: 'The tender is closed. This does not say whether it was awarded.' },
  cancelled: { label: 'Cancelled' }, unsuccessful: { label: 'Unsuccessful (no award)' }, withdrawn: { label: 'Withdrawn' }, not_stated: { label: 'Not stated in the sources' },
};
export const CONTRACT_STATUS: VocabMap = {
  pending: { label: 'Awarded, contract not yet signed' }, active: { label: 'Contract in force', definition: 'The contract is in force. This does not show that a system is in use.' },
  completed: { label: 'Contract completed' }, terminated: { label: 'Contract terminated' }, cancelled: { label: 'Award cancelled' }, not_stated: { label: 'Not stated in the sources' },
};
export const CATEGORY: VocabMap = { goods: { label: 'Goods' }, services: { label: 'Services' }, works: { label: 'Works' }, mixed: { label: 'Mixed' }, not_stated: { label: 'Not stated' } };
export const TECHNOLOGY: VocabMap = {
  machine_learning: { label: 'Machine learning' }, computer_vision: { label: 'Computer vision' }, biometric_identification: { label: 'Biometric identification (incl. facial recognition)' },
  natural_language: { label: 'Language technology (chatbots, NLP, speech)' }, generative_ai: { label: 'Generative AI' }, automated_decision: { label: 'Automated decision-making or scoring' },
  predictive_analytics: { label: 'Predictive analytics' }, robotic_process_automation: { label: 'Robotic process automation' }, ai_infrastructure: { label: 'AI computing infrastructure' },
  ai_services_general: { label: 'AI services (unspecified)' }, other: { label: 'Other' }, not_stated: { label: 'Not stated in the sources' },
};
export const TECH_BASIS: VocabMap = {
  stated_by_source: { label: 'Stated by the source' }, keyword_rule: { label: 'Keyword rule (not confirmed by a person)', definition: 'Assigned by a written keyword rule on the notice text; a person has not confirmed it.' },
  person: { label: 'Classified by a person' },
};
export const VALUE_TYPE: VocabMap = {
  estimated: { label: 'Estimated value (tender)', definition: 'The value the authority estimated before the award. It is not what was paid.' },
  framework_maximum: { label: 'Framework maximum', definition: 'The most that may be spent under a framework agreement. It is not what was paid.' },
  awarded: { label: 'Awarded value' }, contract_total: { label: 'Total contract value' }, obligated: { label: 'Amount obligated (United States)', definition: 'The amount the government has committed to pay so far, as reported to USAspending.gov.' },
};
export const AWARD_VALUE_TYPES = ['awarded', 'contract_total', 'obligated'];
export const METHOD: VocabMap = {
  open: { label: 'Open procedure' }, selective: { label: 'Selective or restricted procedure' }, limited: { label: 'Limited or negotiated procedure' }, direct: { label: 'Direct award' },
  framework_call_off: { label: 'Call-off from a framework agreement' }, other: { label: 'Other' }, not_stated: { label: 'Not stated' },
};
export const SECTOR: VocabMap = {
  health: { label: 'Health' }, welfare: { label: 'Welfare and social services' }, employment: { label: 'Employment' }, education: { label: 'Education' }, migration: { label: 'Migration and borders' },
  policing_justice: { label: 'Policing and justice' }, finance: { label: 'Public finance' }, tax: { label: 'Tax and customs' }, insurance: { label: 'Insurance' }, housing: { label: 'Housing' },
  public_administration: { label: 'Public administration' }, transport: { label: 'Transport' }, defence: { label: 'Defence' }, research: { label: 'Research' }, other: { label: 'Other' }, not_stated: { label: 'Not stated' },
};
export const DEPLOYMENT: VocabMap = {
  not_evidenced: { label: 'Use not evidenced', definition: 'The sources show a procurement, not whether the system is in use. An award or a contract is not a deployment.' },
  evidenced: { label: 'Use stated in a source', definition: 'A source cited on the record states that the system is in use.' },
};
export const CLAUSE: VocabMap = {
  disclosed: { label: 'Disclosed', definition: 'The documents consulted contain this clause; its text is quoted as published, with its source.' },
  not_disclosed: { label: 'Not disclosed', definition: 'The documents consulted do not disclose such a clause. This does not mean the contract has none.' },
};
export const CLAUSES = [
  { key: 'oversight', label: 'Human oversight clause' }, { key: 'audit', label: 'Audit rights clause' }, { key: 'transparency', label: 'Transparency clause' },
  { key: 'data_protection', label: 'Data protection clause' }, { key: 'accountability', label: 'Accountability clause' },
] as const;
export const SOURCE_TYPES: VocabMap = {
  prior_notice: { label: 'Prior information notice' }, tender_notice: { label: 'Contract notice (call for tenders)' }, award_notice: { label: 'Award notice' },
  contract_document: { label: 'Contract or framework agreement (published)' }, official_register: { label: 'Official contract register or open-data record (OCDS, award database)' },
  tender_documents: { label: 'Tender documents (specifications)' }, audit_report: { label: 'Audit or inspection report' }, budget_document: { label: 'Budget or spending document' },
  authority_announcement: { label: 'Announcement of the authority' }, supplier_statement: { label: 'Statement by the supplier' }, press: { label: 'Press' }, research: { label: 'Research' }, other: { label: 'Other' },
};
export const OFFICIAL_SOURCE_TYPES = ['prior_notice', 'tender_notice', 'award_notice', 'contract_document', 'official_register', 'tender_documents', 'audit_report', 'budget_document', 'authority_announcement'];
/** Source types that can show an award (the award needs one of them, marked as establishing the stage). */
export const AWARD_SOURCE_TYPES = ['award_notice', 'contract_document', 'official_register', 'audit_report'];
export const EVENT_TYPES: VocabMap = {
  planned: { label: 'Prior information published' }, tender_published: { label: 'Tender published' }, tender_deadline: { label: 'Deadline for tenders' }, award: { label: 'Award' },
  contract_signed: { label: 'Contract signed' }, amendment: { label: 'Contract amended' }, renewal: { label: 'Renewal or extension' }, termination: { label: 'Terminated' }, completed: { label: 'Completed' }, other: { label: 'Other step' },
};

const stage = (r: Record<string, any>) => r.procurement_stage as string | null;
const awarded = (r: Record<string, any>) => AWARD_STAGES.includes(stage(r) ?? '');
const clauseFields = (): FieldDef[] => CLAUSES.flatMap((c) => [
  { name: `${c.key}_clause_status`, label: c.label, kind: 'enum' as const, table: 'specific' as const, vocab: CLAUSE, required: true, filter: true, facet: true,
    help: 'Disclosed (quote it) or not disclosed in the documents consulted. Never inferred.' },
  { name: `${c.key}_clause_text`, label: `${c.label}: text as published`, kind: 'longtext' as const, table: 'specific' as const, max: 6000, required: (r: Record<string, any>) => r[`${c.key}_clause_status`] === 'disclosed' },
  { name: `${c.key}_clause_source`, label: `${c.label}: source`, kind: 'url' as const, table: 'specific' as const, required: (r: Record<string, any>) => r[`${c.key}_clause_status`] === 'disclosed' },
]);
const FIELDS: FieldDef[] = [
  { name: 'title', label: 'Title', kind: 'text', table: 'common', required: true, max: 300, help: 'The authority and what it buys, e.g. "City of Sample — chatbot for citizen services".' },
  { name: 'summary', label: 'Summary', kind: 'longtext', table: 'common', required: true, max: 6000, help: 'In our own words: what is bought, from whom, at which stage. A tender is written as a tender.' },
  { name: 'country', label: 'Country', kind: 'country', table: 'common', required: true, filter: true },
  { name: 'other_countries', label: 'Other countries concerned', kind: 'countries', table: 'common' },
  { name: 'jurisdiction', label: 'Region or municipality', kind: 'text', table: 'common', max: 200 },
  { name: 'date_key', label: 'Main date', kind: 'date', table: 'common', help: 'Set from the award date, else the tender publication date.' },
  { name: 'procurement_stage', label: 'Stage', kind: 'enum', table: 'specific', vocab: STAGE, required: true, filter: true, facet: true, help: 'The furthest stage the sources show. A tender is not an award.' },
  { name: 'tender_status', label: 'Tender status', kind: 'enum', table: 'specific', visibility: { subset: "x.procurement_stage = 'tender'", label: 'at the tender stage' }, vocab: TENDER_STATUS, required: (r) => stage(r) !== 'planning', filter: true, facet: true },
  { name: 'contract_status', label: 'Contract status', kind: 'enum', table: 'specific', visibility: { subset: "x.procurement_stage IN ('award', 'contract')", label: 'at the award or contract stage' }, vocab: CONTRACT_STATUS, required: awarded, filter: true, facet: true, help: 'Only with an award. A contract in force is not a deployment.' },
  { name: 'procurement_id', label: 'Procurement identifier', kind: 'text', table: 'specific', visibility: 'identity', max: 300, help: 'As published: OCDS ocid, TED procedure identifier, notice number.' },
  { name: 'notice_id', label: 'Notice', kind: 'text', table: 'specific', visibility: 'identity', max: 300 },
  { name: 'contract_id', label: 'Contract identifier', kind: 'text', table: 'specific', visibility: { subset: "x.procurement_stage IN ('award', 'contract')", label: 'at the award or contract stage' }, max: 300, help: 'Only with an award.' },
  { name: 'authority_name', label: 'Contracting authority', kind: 'text', table: 'specific', required: true, max: 300 },
  { name: 'authority_entity_id', label: 'Contracting authority (entity)', kind: 'entity', table: 'specific', entity: { role: 'authority', types: ['AUTH', 'INST', 'DEPT', 'ORG'], nameField: 'authority_name' } },
  { name: 'procuring_org_name', label: 'Procuring organisation', kind: 'text', table: 'specific', max: 300, help: 'The body that ran the procedure, where it is not the authority (e.g. a central purchasing body).' },
  { name: 'procuring_org_entity_id', label: 'Procuring organisation (entity)', kind: 'entity', table: 'specific', entity: { role: 'procuring_organisation', types: ['AUTH', 'INST', 'DEPT', 'ORG'], nameField: 'procuring_org_name' } },
  { name: 'supplier_name', label: 'Supplier', kind: 'text', table: 'specific', visibility: { subset: "x.procurement_stage IN ('award', 'contract')", label: 'at the award or contract stage' }, max: 300, required: awarded, help: 'Only with an award. The supplier is not necessarily the developer of the model.' },
  { name: 'supplier_entity_id', label: 'Supplier (entity)', kind: 'entity', table: 'specific', entity: { role: 'supplier', types: ['CO', 'ORG', 'INST'], nameField: 'supplier_name' } },
  { name: 'other_suppliers', label: 'Other suppliers (as published)', kind: 'list', table: 'specific', visibility: { subset: "x.procurement_stage IN ('award', 'contract')", label: 'at the award or contract stage' }, help: 'Further awardees of the same notice, e.g. of a framework agreement.' },
  { name: 'subcontractor_name', label: 'Subcontractor', kind: 'text', table: 'specific', visibility: { subset: "x.procurement_stage IN ('award', 'contract')", label: 'at the award or contract stage' }, max: 300, help: 'Only where a source names it, and only with an award.' },
  { name: 'subcontractor_entity_id', label: 'Subcontractor (entity)', kind: 'entity', table: 'specific', entity: { role: 'subcontractor', types: ['CO', 'ORG', 'INST'], nameField: 'subcontractor_name' } },
  { name: 'ai_system_name', label: 'AI system or technology (as named)', kind: 'text', table: 'specific', max: 300 },
  { name: 'ai_system_entity_id', label: 'AI system (entity)', kind: 'entity', table: 'specific', entity: { role: 'ai_system', types: ['SYS', 'MOD'], nameField: 'ai_system_name' } },
  { name: 'model_developer_name', label: 'Developer of the model or system', kind: 'text', table: 'specific', max: 300, help: 'Only where a source states it. Never copied from the supplier.' },
  { name: 'model_developer_entity_id', label: 'Developer (entity)', kind: 'entity', table: 'specific', entity: { role: 'developer', types: ['CO', 'ORG', 'INST'], nameField: 'model_developer_name' } },
  { name: 'model_developer_source_url', label: 'Developer: source', kind: 'url', table: 'specific', required: (r) => !!r.model_developer_name },
  { name: 'description_original', label: 'Description as published', kind: 'longtext', table: 'specific', max: 8000 },
  { name: 'description_language', label: 'Language of the description', kind: 'text', table: 'specific', max: 12 },
  { name: 'procurement_category', label: 'Category', kind: 'enum', table: 'specific', vocab: CATEGORY, filter: true, facet: true },
  { name: 'classification_codes', label: 'Classification codes (as published)', kind: 'list', table: 'specific', help: 'With their scheme: CPV:72212000, UNSPSC:43230000, PSC:DA01, NAICS:541512.' },
  { name: 'technology', label: 'AI technology', kind: 'enum', table: 'specific', vocab: TECHNOLOGY, required: true, filter: true, facet: true },
  { name: 'technology_basis', label: 'Technology: basis', kind: 'enum', table: 'specific', vocab: TECH_BASIS, required: (r) => !!r.technology && r.technology !== 'not_stated' },
  { name: 'value_amount', label: 'Value', kind: 'number', table: 'specific' },
  { name: 'value_currency', label: 'Currency', kind: 'currency', table: 'specific', required: (r) => r.value_amount != null },
  { name: 'value_type', label: 'Kind of value', kind: 'enum', table: 'specific', vocab: VALUE_TYPE, required: (r) => r.value_amount != null, filter: true },
  { name: 'value_source_url', label: 'Value: source', kind: 'url', table: 'specific', required: (r) => r.value_amount != null },
  { name: 'tender_published_on', label: 'Tender published', kind: 'date', table: 'specific' },
  { name: 'tender_deadline', label: 'Deadline for tenders', kind: 'date', table: 'specific', visibility: { subset: "x.procurement_stage = 'tender'", label: 'at the tender stage' } },
  { name: 'award_date', label: 'Award date', kind: 'date', table: 'specific', visibility: { subset: "x.procurement_stage IN ('award', 'contract')", label: 'at the award or contract stage' }, required: awarded },
  { name: 'contract_start', label: 'Contract start', kind: 'date', table: 'specific', visibility: { subset: "x.procurement_stage IN ('award', 'contract')", label: 'at the award or contract stage' } },
  { name: 'contract_end', label: 'Contract end', kind: 'date', table: 'specific', visibility: { subset: "x.procurement_stage IN ('award', 'contract')", label: 'at the award or contract stage' } },
  { name: 'duration', label: 'Duration (as published)', kind: 'text', table: 'specific', visibility: { subset: "x.procurement_stage IN ('award', 'contract')", label: 'at the award or contract stage' }, max: 300 },
  { name: 'renewal_options', label: 'Renewal options', kind: 'longtext', table: 'specific', visibility: { subset: "x.procurement_stage IN ('award', 'contract')", label: 'at the award or contract stage' }, max: 2000 },
  { name: 'procurement_method', label: 'Procedure', kind: 'enum', table: 'specific', vocab: METHOD, filter: true, facet: true },
  { name: 'purpose', label: 'Purpose', kind: 'longtext', table: 'specific', max: 4000 },
  { name: 'sector', label: 'Sector', kind: 'enum', table: 'specific', vocab: SECTOR, required: true, filter: true, facet: true },
  { name: 'status_as_of', label: 'Status as of', kind: 'date', table: 'specific', required: true, help: 'The date on which a source last confirmed the stage and status.' },
  { name: 'deployment_status', label: 'Use of the system', kind: 'enum', table: 'specific', vocab: DEPLOYMENT, required: true, filter: true, facet: true, help: 'An award is not a deployment. "Use stated" needs its own source.' },
  { name: 'deployment_source_url', label: 'Use of the system: source', kind: 'url', table: 'specific', required: (r) => r.deployment_status === 'evidenced' },
  ...clauseFields(),
  { name: 'selection_basis', label: 'Selection rule (internal)', kind: 'text', table: 'specific', public: false, max: 1000 },
];

const inSources = (r: FullRecord, url: unknown) => typeof url === 'string' && r.sources.some((s) => s.url === url);
/** Words that state use. In a record without evidence of use they may present an award as a deployment. */
const USE_WORDS = /\b(deploy(s|ed|ing)?|rolled out|in use|uses|is using|went live|operat(es|ing) the system)\b/i;

function checklist(r: FullRecord): CheckItem[] {
  const s = stage(r);
  const award = awarded(r);
  const awardFacts = [r.supplier_name, r.supplier_entity_id, r.subcontractor_name, r.award_date, r.contract_status, r.contract_id].some((v) => v != null && v !== '') || (r.other_suppliers ?? []).length > 0
    || (r.value_type && AWARD_VALUE_TYPES.includes(r.value_type));
  const stageSource = r.sources.some((x) => (x.role === 'establishes_status' || x.role === 'official_decision') && (!award || AWARD_SOURCE_TYPES.includes(x.source_type ?? '')));
  const items: CheckItem[] = [
    { id: 'tender_not_award', ok: award || !awardFacts, blocking: true, text: award || !awardFacts ? 'No award facts on a record without an award' : 'A tender is not an award: a supplier, award date, contract status or awarded value is recorded although the sources show no award',
      hint: 'Set the stage to "Award" only with an award notice or a published contract; otherwise remove the award facts.' },
    { id: 'stage_source', ok: stageSource, blocking: true, text: stageSource ? 'The stage has its source' : award ? 'No award notice, contract or register entry is marked as establishing the award' : 'No source is marked as establishing the stage',
      hint: 'Mark the notice (or, for an award, the award notice, the published contract or the register entry) as "establishes the status".' },
    { id: 'value_source', ok: r.value_amount == null || (!!r.value_currency && !!r.value_type && inSources(r, r.value_source_url)), blocking: true,
      text: r.value_amount == null ? 'No value recorded' : r.value_currency && r.value_type && inSources(r, r.value_source_url) ? 'The value has its currency, its kind and its source' : 'A value needs its currency, its kind and a source that is cited on the record' },
    { id: 'developer_rule', ok: !r.model_developer_name || inSources(r, r.model_developer_source_url), blocking: true,
      text: !r.model_developer_name ? 'No developer recorded (the supplier is not assumed to be the developer)' : inSources(r, r.model_developer_source_url) ? 'The developer has its own source' : 'A supplier is not the model developer: the developer needs its own source, cited on the record' },
    { id: 'deployment_rule', ok: r.deployment_status !== 'evidenced' || inSources(r, r.deployment_source_url), blocking: true,
      text: r.deployment_status !== 'evidenced' ? 'Use of the system is not stated (an award is not a deployment)' : inSources(r, r.deployment_source_url) ? 'The use of the system has its source' : 'An award is not a deployment: "use stated" needs a source, cited on the record, that states the system is in use' },
  ];
  for (const c of CLAUSES) {
    const st = r[`${c.key}_clause_status`], src = r[`${c.key}_clause_source`];
    if (st === 'disclosed') items.push({ id: `clause_${c.key}`, ok: !!r[`${c.key}_clause_text`] && inSources(r, src), blocking: true,
      text: r[`${c.key}_clause_text`] && inSources(r, src) ? `${c.label}: quoted with its source` : `${c.label}: a disclosed clause is quoted as published, from a source cited on the record` });
  }
  if (r.technology_basis === 'keyword_rule') items.push({ id: 'technology_rule', ok: false, warn: true, text: 'The AI technology was assigned by a keyword rule', hint: 'Confirm it from the documents and set the basis to "classified by a person" or "stated by the source".' });
  if (r.deployment_status !== 'evidenced' && USE_WORDS.test(`${r.title} ${r.summary}`))
    items.push({ id: 'wording', ok: false, warn: true, text: 'The title or summary says the system is used ("deployed", "in use" …) although no source on the record states it', hint: 'An award is not a deployment: write what was bought.' });
  if (r.supplier_name && r.model_developer_name && r.supplier_name.trim().toLowerCase() === r.model_developer_name.trim().toLowerCase())
    items.push({ id: 'developer_same', ok: true, text: 'Supplier and developer are the same organisation, as the developer’s own source states' });
  items.push({ id: 'notes', ok: true, text: `Shown publicly with the notes: ${s === 'tender' || s === 'planning' ? '"A tender is not an award." ' : ''}"An award is not a deployment." "The supplier is not necessarily the developer."` });
  return items;
}

/** What follows by rule (applied before every write). Never fills a supplier, a developer, a clause or the use of the system. */
function normalise(r: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  if (r.award_date || r.tender_published_on) out.date_key = r.award_date ?? r.tender_published_on;
  if (!r.deployment_status) out.deployment_status = 'not_evidenced';
  return out;
}

export const PROCUREMENT = defineObservatory({
  dataset: 'procurement', recordType: 'pr_procurements', prefix: 'PR', label: 'Procurement', plural: 'Procurement & Vendors', apiPath: '/v1/procurement', slug: 'procurement', area: 'observatories',
  fields: FIELDS, sourceTypes: SOURCE_TYPES, officialSourceTypes: OFFICIAL_SOURCE_TYPES, eventTypes: EVENT_TYPES, statusField: 'procurement_stage',
  checklist, normalise,
  searchText: (r) => [r.authority_name, r.procuring_org_name, r.supplier_name, ...(r.other_suppliers ?? []), r.subcontractor_name, r.ai_system_name, r.model_developer_name, r.procurement_id, r.contract_id,
    r.description_original, r.purpose].filter(Boolean).join(' '),
  card: (r) => ({ procurement_stage: r.procurement_stage ?? null, stage_label: STAGE[r.procurement_stage]?.label ?? null, authority: r.authority_name ?? null, supplier: r.supplier_name ?? null,
    value: r.value_amount ?? null, currency: r.value_currency ?? null, value_type: r.value_type ?? null, not_an_award: ['planning', 'tender'].includes(r.procurement_stage), not_a_deployment: r.deployment_status !== 'evidenced' }),
  keywords: [],   // the selection rules are in selection.ts (strong and weak keywords in several languages, classification codes)
  staleAfterDays: 183,
  sorts: { award: 'x.award_date', tender: 'x.tender_published_on', value: 'x.value_amount', authority: 'lower(x.authority_name)', supplier: 'lower(x.supplier_name)', stage: 'x.procurement_stage' },
  methodology: {
    wording: 'approved',   // owner's instruction of 18 Nov 2026, evening (DECISIONS.md, Procurement decisions, item 1)
    rules: [
      { id: 'tender_not_award', text: 'A tender is not an award. A supplier, an award date and an awarded value are shown only where an award notice, a published contract or an official register shows the award.' },
      { id: 'award_not_deployment', text: 'An award is not a deployment. A contract shows what an authority bought, not whether the system is in use. Use is shown only where a source cited on the record states it.' },
      { id: 'supplier_not_developer', text: 'A supplier is not necessarily the developer of the model or system. The developer is shown only where a source states it.' },
      { id: 'value', text: 'A value is shown only with its currency, its kind (estimated, awarded, contract total, amount obligated) and the source that states it. Values of different kinds are not added up.' },
      { id: 'clauses', text: 'Clauses on human oversight, audit rights, transparency, data protection and accountability are quoted as published, with their source, or marked "not disclosed" in the documents consulted. They are never inferred. "Not disclosed" does not mean the contract has no such clause.' },
      { id: 'selection', text: 'Collected notices are selected by written keyword rules in several languages and by classification codes, without AI. Every selected notice is checked against its sources before it is published; nothing is published automatically.' },
    ],
    limitations: ['It is not a complete list of public AI procurement. It contains notices that our written rules selected from free public sources, and records a person added, checked against their sources.',
      'A country with more records is not necessarily a country that buys more AI: it may publish more of its procurement, in more detail, in the portals we read.',
      'Many contracts are not published with their clauses. "Not disclosed" describes the documents we could consult, not the contract.'],
  },
});
