// The record types of the AI Risk Intelligence Observatory's trackers (docs/OBSERVATORIES.md §29; migrations 315–317):
//   * AI Risk Register statements (ai-risk-register, RR-…): a risk category's definition, or what an official assessment
//     says about it, in the source's own words, with the evidence level those words support;
//   * AI Security Incidents & Attacks (ai-security-incidents, SI-…): documented attacks on and misuse of AI systems, as
//     authoritative public sources report them;
//   * AI Risk Assessments by Governments (ai-risk-assessments, RA-…): official assessments and the risks they cover.
// All three live on the shared observatory scaffold (sources, claims, versions, verification, review, the monthly gate,
// search). Collectors create CANDIDATES; a person publishes. No AI anywhere. Public wording is DRAFT.
import { defineObservatory } from '../../observatory/registry.js';
import type { CheckItem, FieldDef, FullRecord, VocabMap } from '../../observatory/types.js';
import { RISK_LABELS } from '../../observatories/taxonomy.js';

/** The register's risk categories: the observatories' risk taxonomy (taxonomy.ts) — its labels reused, never repeated —
 *  plus three categories the official assessments use. The same list is a CHECK in migrations 315–317. */
export const RISK_REGISTER_CATEGORIES: VocabMap = {
  cyber_risk: { label: RISK_LABELS.cyber_risk!, definition: 'AI used to carry out or assist cyberattacks, and attacks on AI systems themselves.' },
  bio_chem_misuse: { label: RISK_LABELS.bio_chem_misuse!, definition: 'AI that eases access to knowledge or capabilities for biological or chemical weapons.' },
  autonomous_systems_risk: { label: 'Autonomous systems and loss of control', definition: 'AI systems acting outside human control or oversight, including hypothesised loss-of-control scenarios.' },
  misinformation_manipulation: { label: RISK_LABELS.misinformation_manipulation!, definition: 'AI-generated content used to deceive or to influence beliefs and behaviour.' },
  harmful_content_fraud: { label: 'Fraud and harmful synthetic content', definition: 'AI-generated content used for fraud, extortion, impersonation or abuse (e.g. deepfakes).' },
  algorithmic_discrimination: { label: RISK_LABELS.algorithmic_discrimination!, definition: 'Unfair or unequal treatment produced or amplified by AI systems.' },
  privacy: { label: 'Privacy and data protection', definition: 'Leakage, misuse or inference of personal data through AI systems.' },
  power_concentration: { label: RISK_LABELS.power_concentration!, definition: 'Concentration of market, economic or political power through AI.' },
  critical_infrastructure: { label: RISK_LABELS.critical_infrastructure!, definition: 'AI-related risks to energy, water, transport, health, finance and other essential services.' },
  labour_displacement: { label: 'Labour-market disruption', definition: 'Displacement of work and changes in employment and wages caused by AI.' },
  incidents_failures: { label: 'Malfunctions and failures', definition: 'Harm from AI systems that fail or behave unreliably (e.g. fabricated information).' },
  systemic_risk: { label: RISK_LABELS.systemic_risk!, definition: 'Risks to systems as a whole (financial, social, political) from the spread of AI.' },
};
export const RISK_CODES = Object.keys(RISK_REGISTER_CATEGORIES);

/** The evidence level of a statement — the WRITTEN RULE a person applies when approving it (DRAFT). */
export const EVIDENCE_LEVELS: VocabMap = {
  documented_events: { label: 'Documented events', definition: 'The source reports, in its own words, that the harm or misuse has occurred (incidents, observed use, measured real-world effects).' },
  potential_risk: { label: 'Potential risk', definition: 'The source says AI can or could cause it — from capabilities, tests or laboratory evidence — without reporting that it has occurred in the real world.' },
  speculative_scenario: { label: 'Speculative scenario', definition: 'The source presents it as a hypothesised or future scenario, or says experts disagree whether it is possible. Never shown as a fact.' },
};
export const STATEMENT_ROLES: VocabMap = {
  definition: { label: 'Definition', definition: 'How an official source defines the risk category.' },
  assessment: { label: 'Assessment', definition: 'What an official assessment says about the risk, with the evidence level its words support.' },
};

const QUOTED_SOURCE_TYPES: VocabMap = {
  official_report: { label: 'Official report or assessment' }, official_page: { label: 'Official page of a public body' },
  developer_report: { label: 'Developer\'s own report' }, knowledge_base: { label: 'Public knowledge base (e.g. MITRE ATLAS)' }, other: { label: 'Other' },
};
const OFFICIAL = ['official_report', 'official_page'];
const DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const checkQuote = (r: FullRecord, quote: string, url: string): CheckItem[] => [
  { id: 'quoted', ok: !!(r[quote] ?? '').trim() && !!(r[url] ?? '').trim(), blocking: true, text: 'The item has its source address and the source\'s own words' },
  { id: 'quote_checked', ok: true, warn: true, text: 'Open the source and check that the quoted words are there, unchanged (the monthly collector re-checks them)' },
];

// ------------------------------------------------------------------ AI Risk Register statements (315)
const REGISTER_FIELDS: FieldDef[] = [
  { name: 'title', label: 'Title (our neutral words)', kind: 'text', table: 'common', required: true, max: 300, help: 'E.g. "Cybersecurity — International AI Safety Report 2026". Never a ranking or an alarm.' },
  { name: 'country', label: 'Country of the source (or INT)', kind: 'country', table: 'common' },
  { name: 'date_key', label: 'Main date', kind: 'date', table: 'common', help: 'Set from the source date.' },
  { name: 'category', label: 'Risk category', kind: 'enum', table: 'specific', vocab: RISK_REGISTER_CATEGORIES, required: true, filter: true, facet: true, visibility: 'identity' },
  { name: 'role', label: 'Kind of statement', kind: 'enum', table: 'specific', vocab: STATEMENT_ROLES, required: true, filter: true, facet: true, visibility: 'identity' },
  { name: 'evidence_level', label: 'Evidence level (a person decides, by the written rule)', kind: 'enum', table: 'specific', vocab: EVIDENCE_LEVELS, required: (r) => r.role === 'assessment', filter: true, facet: true,
    help: 'Documented events: the source reports that it has happened. Potential risk: the source says it can or could happen, without real-world occurrence. Speculative scenario: the source presents it as a hypothesised scenario or says experts disagree.' },
  { name: 'quote', label: 'The source\'s own words', kind: 'longtext', table: 'specific', required: true, max: 1500, help: 'Exactly as the source writes it. Never rewritten or shortened inside a sentence.' },
  { name: 'source_url', label: 'Source', kind: 'url', table: 'specific', required: true, visibility: 'identity' },
  { name: 'source_title', label: 'Title of the source', kind: 'text', table: 'specific', required: true, max: 400 },
  { name: 'source_publisher', label: 'Publisher of the source', kind: 'text', table: 'specific', required: true, max: 300 },
  { name: 'source_date', label: 'Date of the source', kind: 'date', table: 'specific', required: true },
  { name: 'locator', label: 'Page or section (as the source numbers it)', kind: 'text', table: 'specific', max: 200 },
  { name: 'source_licence', label: 'Licence of the source (as it states it)', kind: 'text', table: 'specific', max: 200 },
  { name: 'source_date_basis', label: 'How the source date is known (when not the document\'s own date)', kind: 'text', table: 'specific', max: 300 },
  { name: 'assessment_id', label: 'The assessment (risk-assessments tracker)', kind: 'text', table: 'specific', max: 40, help: 'RA-… id of the assessment this statement comes from, when it is in the tracker.' },
  { name: 'selection_basis', label: 'Selection basis (internal)', kind: 'text', table: 'specific', public: false },
];
export const AI_RISK_REGISTER = defineObservatory({
  publicSummary: false,   // a tracker record type: its rows show the coded fields and the source's words, never a summary
  dataset: 'ai-risk-register', recordType: 'arr_statements', prefix: 'RR', label: 'Risk register statement', plural: 'AI Risk Register', apiPath: '/v1/ai-risk-register',
  slug: 'ai-risk-register', area: 'observatories', fields: REGISTER_FIELDS, sourceTypes: QUOTED_SOURCE_TYPES, officialSourceTypes: OFFICIAL, statusField: 'evidence_level',
  checklist: (r) => [
    ...checkQuote(r, 'quote', 'source_url'),
    { id: 'level_by_role', ok: r.role !== 'assessment' || !!r.evidence_level, blocking: true, text: 'An assessment statement has its evidence level (documented events, potential risk or speculative scenario)' },
    { id: 'level_rule', ok: true, warn: true, text: 'Evidence level: "documented" only where the source says it has happened; "speculative" where the source calls it a scenario or says experts disagree. A speculative scenario is never shown as a fact.' },
    { id: 'date_form', ok: !r.source_date || DATE.test(r.source_date), blocking: true, text: 'The source date reads YYYY, YYYY-MM or YYYY-MM-DD' },
  ],
  normalise: (r) => (r.source_date ? { date_key: r.source_date } : {}),
  searchText: (r) => [r.source_title, r.source_publisher, r.quote].filter(Boolean).join(' '),
  card: (r) => ({ category: r.category ?? null, role: r.role ?? null, evidence_level: r.evidence_level ?? null, source_publisher: r.source_publisher ?? null, source_date: r.source_date ?? null }),
  keywords: ['risk', 'assessment'], staleAfterDays: 365,
  sorts: { date: 'x.source_date', category: 'x.category' },
  methodology: {
    wording: 'draft',
    rules: [
      { id: 'quoted', text: 'DRAFT — Every statement carries its official source and the source\'s own words, unchanged; the monthly collector re-checks that the words are still there.' },
      { id: 'levels', text: 'DRAFT — The evidence level follows a written rule and is decided by the person who approves the statement: documented events (the source says it has happened), potential risk (it can or could happen), speculative scenario (a hypothesised scenario, or experts disagree). A speculative scenario is never shown as a fact.' },
      { id: 'incidents', text: 'DRAFT — Incidents are not copied into the register: it links to the AI Incident Map and counts its published cases by a fixed mapping of harm types.' },
    ],
    limitations: ['DRAFT — The evidence level describes what a source\'s words support; it is not a measure of how likely or how severe a risk is.'],
  },
});

// ------------------------------------------------------------------ AI Security Incidents & Attacks (316)
export const SECURITY_SOURCE_KINDS: VocabMap = {
  developer_threat_report: { label: 'Developer\'s threat report', definition: 'A developer\'s own report on malicious use of its AI systems (e.g. operations it disrupted).' },
  government_advisory: { label: 'Government advisory', definition: 'A public security advisory or announcement of a government body (a CERT, a police or security agency).' },
  atlas_case_study: { label: 'MITRE ATLAS case study', definition: 'A real-world incident case study of the MITRE ATLAS knowledge base (exercises and research are left out).' },
};
export const ACTOR_TYPES: VocabMap = {
  state_linked: { label: 'State-linked (as stated)', definition: 'The source attributes the activity to actors linked to a state.' },
  criminal: { label: 'Criminal (as stated)', definition: 'The source describes the actors as criminals or financially motivated.' },
  commercial: { label: 'Commercial (as stated)', definition: 'The source attributes it to a company or a commercial operation (e.g. influence-for-hire).' },
  researcher: { label: 'Researcher or disclosed tester', definition: 'The activity was carried out and disclosed by a researcher (a real system was affected).' },
  not_stated: { label: 'Not stated', definition: 'The source does not say who the actor is.' },
};
export const TECHNIQUES: VocabMap = {
  phishing_social_engineering: { label: 'Phishing and social engineering' }, malware_development: { label: 'Malware development' }, influence_operation: { label: 'Influence operation' },
  fraud_scam: { label: 'Fraud or scam' }, reconnaissance: { label: 'Reconnaissance' }, vulnerability_research: { label: 'Vulnerability research' }, prompt_injection: { label: 'Prompt injection' },
  jailbreak: { label: 'Jailbreak' }, data_poisoning: { label: 'Data poisoning' }, model_extraction: { label: 'Model or data extraction' }, evasion: { label: 'Evasion of an AI model' },
  supply_chain: { label: 'AI supply-chain compromise' }, deepfake_impersonation: { label: 'Deepfake or voice impersonation' },
  impersonation: { label: 'Impersonation', definition: 'ATLAS "Impersonation": posing as a trusted person or organisation (not necessarily with synthetic media).' },
  financial_harm: { label: 'Financial harm', definition: 'ATLAS "Financial Harm": an impact on the victim, not a technique of fraud.' }, automated_intrusion: { label: 'Automated intrusion (AI agent)' }, other: { label: 'Other' },
};
export const INCIDENT_STATUS: VocabMap = {
  confirmed_by_source: { label: 'Reported as having happened', definition: 'The source reports the activity as having happened (e.g. it detected and disrupted it). Not independently verified by aipolicy.' },
  alleged: { label: 'Alleged', definition: 'The source reports an allegation or an attribution it does not establish.' },
  pending: { label: 'Pending', definition: 'Under investigation according to the source.' },
};
const INCIDENT_FIELDS: FieldDef[] = [
  { name: 'title', label: 'Title (our neutral words)', kind: 'text', table: 'common', required: true, max: 300, help: 'E.g. "OpenAI — report on malicious uses of AI (2025-06)". Never a ranking or an alarm.' },
  { name: 'country', label: 'Country of the issuer', kind: 'country', table: 'common' },
  { name: 'date_key', label: 'Main date', kind: 'date', table: 'common' },
  { name: 'source_kind', label: 'Kind of source', kind: 'enum', table: 'specific', vocab: SECURITY_SOURCE_KINDS, required: true, filter: true, facet: true, visibility: 'identity' },
  { name: 'issuer', label: 'Issuer (as named)', kind: 'text', table: 'specific', required: true, max: 300 },
  { name: 'activity_date', label: 'Date of the activity (as the source gives it)', kind: 'date', table: 'specific' },
  { name: 'reported_on', label: 'Date of the report', kind: 'date', table: 'specific', required: true },
  { name: 'actor_stated', label: 'Actor (as stated)', kind: 'text', table: 'specific', max: 400 },
  { name: 'actor_type', label: 'Kind of actor (as stated)', kind: 'enum', table: 'specific', vocab: ACTOR_TYPES, required: true, filter: true, facet: true },
  { name: 'techniques', label: 'Techniques', kind: 'list', table: 'specific', required: true },
  { name: 'affected_system', label: 'Affected AI system (as stated)', kind: 'text', table: 'specific', max: 400 },
  { name: 'categories', label: 'Risk categories (register codebook)', kind: 'list', table: 'specific', required: true },
  { name: 'status', label: 'Status', kind: 'enum', table: 'specific', vocab: INCIDENT_STATUS, required: true, filter: true, facet: true },
  { name: 'source_url', label: 'Source', kind: 'url', table: 'specific', required: true, visibility: 'identity' },
  { name: 'source_publisher', label: 'Publisher of the source', kind: 'text', table: 'specific', max: 300 },
  { name: 'source_quote', label: 'The source\'s own words', kind: 'longtext', table: 'specific', required: true, max: 1500 },
  { name: 'atlas_id', label: 'MITRE ATLAS case study id', kind: 'text', table: 'specific', max: 20 },
  { name: 'date_basis', label: 'How the dates are known (and their precision)', kind: 'text', table: 'specific', max: 400 },
  { name: 'selection_basis', label: 'Selection basis (internal)', kind: 'text', table: 'specific', public: false },
];
export const AI_SECURITY_INCIDENTS = defineObservatory({
  publicSummary: false,   // a tracker record type: its rows show the coded fields and the source's words, never a summary
  dataset: 'ai-security-incidents', recordType: 'asi_incidents', prefix: 'SI', label: 'Security incident report', plural: 'AI Security Incidents & Attacks', apiPath: '/v1/ai-security-incidents',
  slug: 'ai-security-incidents', area: 'observatories', fields: INCIDENT_FIELDS, sourceTypes: QUOTED_SOURCE_TYPES, officialSourceTypes: [...OFFICIAL, 'developer_report'], statusField: 'status',
  checklist: (r) => [
    ...checkQuote(r, 'source_quote', 'source_url'),
    { id: 'techniques_known', ok: (r.techniques ?? []).every((x: string) => x in TECHNIQUES), blocking: true, text: 'The techniques use the codebook' },
    { id: 'categories_known', ok: (r.categories ?? []).every((x: string) => RISK_CODES.includes(x)), blocking: true, text: 'The risk categories use the register\'s codebook' },
    { id: 'coded', ok: (r.techniques ?? []).length > 0 && (r.categories ?? []).length > 0 && !!r.actor_type, blocking: true, text: 'Kind of actor, at least one technique and one risk category are coded from the source' },
    { id: 'attribution', ok: true, warn: true, text: 'An attribution the source does not establish is "alleged". Harms to identified people belong in the AI Incident Map, not here.' },
  ],
  normalise: (r) => ({ ...(r.reported_on ? { date_key: r.reported_on } : {}) }),
  searchText: (r) => [r.issuer, r.actor_stated, r.affected_system, r.source_quote, r.atlas_id].filter(Boolean).join(' '),
  card: (r) => ({ source_kind: r.source_kind ?? null, issuer: r.issuer ?? null, reported_on: r.reported_on ?? null, actor_type: r.actor_type ?? null, status: r.status ?? null, categories: r.categories ?? [] }),
  keywords: ['malicious use', 'threat', 'misuse', 'influence operation'], staleAfterDays: 730,
  sorts: { date: 'x.reported_on', issuer: 'x.issuer' },
  methodology: {
    wording: 'draft',
    rules: [
      { id: 'sources', text: 'DRAFT — Only authoritative public sources: developers\' own threat reports on misuse of their systems, government security advisories, and MITRE ATLAS case studies of real-world incidents (exercises and research are left out).' },
      { id: 'as_stated', text: 'DRAFT — Actor, technique and affected system are recorded as the source states them, with the source\'s own words; an attribution the source does not establish is marked "alleged".' },
      { id: 'not_incident_map', text: 'DRAFT — Harms to identified people are cases of the AI Incident Map; a report already used there is not copied here.' },
    ],
    limitations: ['DRAFT — Counts are counts of public reports, not of attacks: most attacks are never reported, and reporting depends on who looks.'],
  },
});

// ------------------------------------------------------------------ AI Risk Assessments by Governments (317)
export const ISSUER_TYPES: VocabMap = {
  national_government: { label: 'National government', definition: 'A government or ministry.' },
  government_agency: { label: 'Government agency', definition: 'A public agency (a standards body, a cyber security agency, a safety institute).' },
  international_body: { label: 'International body', definition: 'An international or intergovernmental organisation or a group of governments.' },
  intergovernmental_report: { label: 'Intergovernmental scientific report', definition: 'A scientific report mandated by governments (e.g. the International AI Safety Report).' },
};
export const ASSESSMENT_TYPES: VocabMap = {
  risk_assessment: { label: 'Risk assessment' }, national_risk_register: { label: 'National risk register' }, threat_assessment: { label: 'Threat assessment' },
  scientific_report: { label: 'Scientific report' }, risk_framework: { label: 'Risk framework or profile' }, declaration: { label: 'Declaration' },
};
const ASSESSMENT_FIELDS: FieldDef[] = [
  { name: 'title', label: 'Title (as the document is titled)', kind: 'text', table: 'common', required: true, max: 400 },
  { name: 'country', label: 'Country of the issuer (or INT)', kind: 'country', table: 'common', filter: true },
  { name: 'date_key', label: 'Main date', kind: 'date', table: 'common' },
  { name: 'issuer', label: 'Issuer (as named)', kind: 'text', table: 'specific', required: true, max: 300, visibility: 'identity' },
  { name: 'issuer_type', label: 'Kind of issuer', kind: 'enum', table: 'specific', vocab: ISSUER_TYPES, required: true, filter: true, facet: true },
  { name: 'document_type', label: 'Kind of document', kind: 'enum', table: 'specific', vocab: ASSESSMENT_TYPES, required: true, filter: true, facet: true },
  { name: 'published_on', label: 'Published', kind: 'date', table: 'specific', required: true, visibility: 'identity' },
  { name: 'risks_covered', label: 'Risks assessed (register codebook)', kind: 'list', table: 'specific' },
  { name: 'risks_defined', label: 'Risks defined (register codebook)', kind: 'list', table: 'specific' },
  { name: 'date_basis', label: 'How the date is known (when not the document\'s own date)', kind: 'text', table: 'specific', max: 300 },
  { name: 'source_url', label: 'Official page', kind: 'url', table: 'specific', required: true, visibility: 'identity' },
  { name: 'source_publisher', label: 'Publisher', kind: 'text', table: 'specific', max: 300 },
  { name: 'source_quote', label: 'The document\'s own words about what it assesses', kind: 'longtext', table: 'specific', required: true, max: 1500 },
  { name: 'licence_stated', label: 'Licence (as the document states it)', kind: 'text', table: 'specific', max: 200 },
  { name: 'selection_basis', label: 'Selection basis (internal)', kind: 'text', table: 'specific', public: false },
];
export const AI_RISK_ASSESSMENTS = defineObservatory({
  publicSummary: false,   // a tracker record type: its rows show the coded fields and the source's words, never a summary
  dataset: 'ai-risk-assessments', recordType: 'ara_assessments', prefix: 'RA', label: 'Risk assessment', plural: 'AI Risk Assessments by Governments', apiPath: '/v1/ai-risk-assessments',
  slug: 'ai-risk-assessments', area: 'observatories', fields: ASSESSMENT_FIELDS, sourceTypes: QUOTED_SOURCE_TYPES, officialSourceTypes: OFFICIAL, statusField: 'document_type',
  checklist: (r) => [
    ...checkQuote(r, 'source_quote', 'source_url'),
    { id: 'risks_known', ok: [...(r.risks_covered ?? []), ...(r.risks_defined ?? [])].length > 0 && [...(r.risks_covered ?? []), ...(r.risks_defined ?? [])].every((x: string) => RISK_CODES.includes(x)), blocking: true, text: 'The risks it assesses or defines use the register\'s codebook (at least one)' },
    { id: 'statements', ok: true, warn: true, text: 'What the assessment says about each risk is entered once, as statements of the AI Risk Register that point to this assessment.' },
  ],
  normalise: (r) => (r.published_on ? { date_key: r.published_on } : {}),
  searchText: (r) => [r.issuer, r.source_publisher, r.source_quote].filter(Boolean).join(' '),
  card: (r) => ({ issuer: r.issuer ?? null, issuer_type: r.issuer_type ?? null, document_type: r.document_type ?? null, published_on: r.published_on ?? null, risks_covered: r.risks_covered ?? [] }),
  keywords: ['risk assessment', 'AI safety report', 'threat assessment'], staleAfterDays: 365,
  sorts: { date: 'x.published_on', issuer: 'x.issuer' },
  methodology: {
    wording: 'draft',
    rules: [
      { id: 'official', text: 'DRAFT — Official national and international assessments only: governments, public agencies, international bodies and government-mandated scientific reports.' },
      { id: 'once', text: 'DRAFT — What an assessment says about each risk is held once, in the AI Risk Register, with its own words and evidence level.' },
    ],
    limitations: ['DRAFT — A curated list, re-checked monthly; aipolicy does not grade assessments or their conclusions.'],
  },
});
