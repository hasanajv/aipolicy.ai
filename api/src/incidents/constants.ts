// AI Incident Map (a database of the Bias Registry arm): enums, labels, definitions and the texts of /methodology.
// Enum codes are those of the data specification (research_notes/Incident map/SPEC.md). Labels and definitions are
// plain English; the definitions of the legal statuses are deliberately careful about what each status does and does
// not establish. The methodology texts need the owner's approval before launch (docs/INCIDENT-MAP.md).
import { countryName } from '../algorithms/constants.js';
export { countryName };

export const SNAPSHOT_ID = '2026-11';
export const COLLECTORS = ['europe', 'north_america', 'rest_of_world', 'core_and_genai'];

export interface EnumItem { label: string; definition?: string }
export type EnumMap = Record<string, EnumItem>;
const plain = (m: Record<string, string>): EnumMap => Object.fromEntries(Object.entries(m).map(([k, label]) => [k, { label }]));

export const SECTORS: EnumMap = plain({
  social_benefits: 'Social benefits', employment: 'Employment', tax_and_revenue: 'Tax and revenue', policing_and_security: 'Policing and security', justice_and_courts: 'Justice and courts',
  migration_and_borders: 'Migration and borders', health: 'Health', education: 'Education', transport_and_mobility: 'Transport and mobility', housing_and_planning: 'Housing and planning',
  finance_credit_insurance: 'Finance, credit and insurance', consumer_and_platforms: 'Consumer services and platforms', media_and_information: 'Media and information', public_services: 'Public services', other: 'Other',
});
export const SYSTEM_TYPES: EnumMap = {
  risk_scoring_or_fraud_detection: { label: 'Risk scoring or fraud detection', definition: 'A system that scores people or cases for risk, or selects them for a fraud check.' },
  eligibility_or_entitlement_decision: { label: 'Eligibility or entitlement decision', definition: 'A system that decides, or prepares the decision, whether a person receives a benefit, a service or a status.' },
  facial_or_biometric_recognition: { label: 'Facial or biometric recognition', definition: 'A system that identifies or verifies people from their face, voice, fingerprints or other body features.' },
  hiring_or_worker_management: { label: 'Hiring or worker management', definition: 'A system used to screen job applicants, or to allocate, monitor, rate or dismiss workers.' },
  credit_or_insurance_scoring: { label: 'Credit or insurance scoring', definition: 'A system that scores people for credit, lending, insurance prices or similar financial decisions.' },
  predictive_policing_or_justice_risk: { label: 'Predictive policing or justice risk assessment', definition: 'A system that predicts where crime may happen or who may offend, or that rates a person\'s risk in criminal justice.' },
  content_recommendation_or_moderation: { label: 'Content recommendation or moderation', definition: 'A system that ranks, recommends, removes or restricts content or accounts.' },
  generative_ai: { label: 'Generative AI', definition: 'A system that produces text, images, audio or video, such as a chatbot or an image generator.' },
  autonomous_vehicle_or_robot: { label: 'Autonomous vehicle or robot', definition: 'A vehicle or machine that moves or acts without a person controlling each step.' },
  automated_debt_or_enforcement: { label: 'Automated debt recovery or enforcement', definition: 'A system that calculates debts, issues demands or fines, or starts enforcement automatically.' },
  medical_or_health_algorithm: { label: 'Medical or health algorithm', definition: 'A system used in diagnosis, triage, treatment or the allocation of care.' },
  education_assessment_or_proctoring: { label: 'Education assessment or proctoring', definition: 'A system that grades students, predicts results or monitors exams.' },
  other: { label: 'Other' },
};
export const AI_INVOLVED: EnumMap = {
  ai_or_machine_learning: { label: 'AI or machine learning', definition: 'The sources describe the system as artificial intelligence or as a model trained on data.' },
  rule_based_automation: { label: 'Rule-based automation', definition: 'The sources describe a system that applied fixed rules automatically, without a trained model. Included because it made decisions about people at scale.' },
  unclear: { label: 'Not clear from the sources', definition: 'The sources do not say how the system worked.' },
};
export const DEPLOYER_TYPES: EnumMap = plain({ public_body: 'Public body', company: 'Company', police_or_justice: 'Police or justice authority', other: 'Other' });
export const HARM_TYPES: EnumMap = plain({
  discrimination: 'Discrimination', wrongful_denial_of_benefit_or_service: 'Wrongful denial of a benefit or service', financial_loss_or_wrongful_debt: 'Financial loss or wrongful debt',
  wrongful_arrest_or_detention: 'Wrongful arrest or detention', privacy_or_data_protection_violation: 'Privacy or data protection violation', loss_of_employment_or_opportunity: 'Loss of employment or opportunity',
  physical_harm_or_death: 'Physical harm or death', psychological_harm: 'Psychological harm', reputational_harm: 'Reputational harm', denial_of_due_process: 'Denial of due process',
});
export const PROTECTED_GROUNDS: EnumMap = plain({
  race_or_ethnicity: 'Race or ethnicity', nationality_or_migration_status: 'Nationality or migration status', sex_or_gender: 'Sex or gender', age: 'Age', disability: 'Disability', religion: 'Religion',
  socioeconomic_status: 'Socioeconomic status', sexual_orientation: 'Sexual orientation', other: 'Other', none_stated: 'None stated in the sources',
});
export const LEGAL_STATUSES: EnumMap = {
  final_court_ruling: { label: 'Final court ruling', definition: 'A court has ruled and, as far as the sources show, the ruling is final (no appeal is pending).' },
  court_ruling_under_appeal: { label: 'Court ruling, under appeal', definition: 'A court has ruled, but an appeal is pending or still possible. The ruling may be changed or set aside.' },
  regulator_decision: { label: 'Regulator decision', definition: 'A regulator or supervisory authority has issued a decision (for example a fine or an order) and the sources show no pending appeal.' },
  regulator_decision_under_appeal: { label: 'Regulator decision, under appeal', definition: 'A regulator has issued a decision that the organisation is challenging. The decision may be changed or annulled.' },
  official_inquiry_finding: { label: 'Finding of an official inquiry', definition: 'An official inquiry, audit office, ombudsman or parliamentary committee has published findings. These are official findings, not a court judgment.' },
  acknowledged_by_operator: { label: 'Acknowledged by the operator', definition: 'The organisation that used the system has itself publicly acknowledged the problem.' },
  settlement_no_admission: { label: 'Settled without admission', definition: 'The matter was settled. A settlement is not a finding of wrongdoing, and the organisation did not admit the claims.' },
  pending_litigation: { label: 'Pending litigation', definition: 'A case has been filed and is not decided. The claims are allegations that have not been proven.' },
  regulator_investigation_open: { label: 'Regulator investigation open', definition: 'A regulator has opened an investigation or announced charges. Nothing has been decided.' },
  study_or_audit_finding: { label: 'Study or audit finding', definition: 'A peer-reviewed study, or an analysis the operator itself disclosed, reports the problem. No court or regulator has ruled on it.' },
  reported_only: { label: 'Reported only', definition: 'The case rests on press or civil-society reporting. No court, regulator or official inquiry has made a finding.' },
  claim_rejected_or_no_violation_found: { label: 'Claim rejected or no violation found', definition: 'A court, tribunal or regulator examined the matter and rejected the claim, found no violation, or found the system compliant.' },
  decision_annulled: { label: 'Decision annulled', definition: 'An earlier decision, fine or ban against the organisation was annulled or cancelled by a court, and no later ruling has restored it.' },
};
export type StatusGroupCode = 'established' | 'alleged_or_pending' | 'reported' | 'not_upheld';
export const STATUS_GROUPS: { code: StatusGroupCode; label: string; definition: string; statuses: string[] }[] = [
  { code: 'established', label: 'Established', definition: 'Decided by a court or regulator, found by an official inquiry, or acknowledged by the organisation itself.',
    statuses: ['final_court_ruling', 'regulator_decision', 'official_inquiry_finding', 'acknowledged_by_operator'] },
  { code: 'alleged_or_pending', label: 'Alleged or pending', definition: 'Under appeal, settled without admission, or not yet decided. These are allegations, not findings.',
    statuses: ['court_ruling_under_appeal', 'regulator_decision_under_appeal', 'settlement_no_admission', 'pending_litigation', 'regulator_investigation_open'] },
  { code: 'reported', label: 'Reported', definition: 'Reported by a study, an audit, the press or civil society. No court or regulator has ruled.',
    statuses: ['study_or_audit_finding', 'reported_only'] },
  { code: 'not_upheld', label: 'Not upheld', definition: 'The matter was examined and the claim was not upheld, or an earlier decision against the organisation was annulled. Shown so the record is complete: these are not findings of harm.',
    statuses: ['claim_rejected_or_no_violation_found', 'decision_annulled'] },
];
/** The organisation's position must be recorded for these groups (a matter that is neither established nor decided in the organisation's favour). */
export const positionRequired = (group: string | null | undefined) => group !== 'established' && group !== 'not_upheld';
/** A sanction amount is listed as a sanction only outside the group "not upheld": an annulled fine is not a sanction (it is told in the outcome text). */
export const sanctionCounts = (group: string | null | undefined) => group !== 'not_upheld';
export const statusGroupOf = (status: string | null | undefined) => STATUS_GROUPS.find((g) => g.statuses.includes(status ?? ''))?.code ?? null;
export const EVIDENCE_GRADES: EnumMap = {
  A: { label: 'A: official document', definition: 'An official primary document was retrieved: a court judgment or order, a regulator\'s decision or press release, the report of an official inquiry, audit office, ombudsman or parliament, or the operator\'s own published admission.' },
  B: { label: 'B: official act through secondary sources, or a study', definition: 'The official act is established through at least two independent reputable secondary sources (the primary document could not be retrieved), or the case rests on a peer-reviewed study or the operator\'s own disclosed analysis.' },
  C: { label: 'C: press or civil-society reporting', definition: 'Press or NGO reporting only (at least two independent outlets, or one in-depth investigation). The legal status shown is as those sources report it.' },
};
export const SOURCE_TYPES: EnumMap = plain({ court_ruling: 'Court ruling', regulator_decision: 'Regulator decision', official_report: 'Official report', legislative_record: 'Legislative record', operator_statement: 'Statement by the operator',
  peer_reviewed_study: 'Peer-reviewed study', press: 'Press', ngo_report: 'NGO report' });
export const OFFICIAL_SOURCE_TYPES = ['court_ruling', 'regulator_decision', 'official_report', 'legislative_record'];
export const RELATED_KINDS: EnumMap = plain({ law: 'Law', register_entry: 'Register entry', other: 'Other' });
export const CONFIDENCE: EnumMap = plain({ high: 'High', medium: 'Medium' });
export const CHANGE_TYPES: EnumMap = {
  added: { label: 'Added', definition: 'The case was published on the map.' },
  updated: { label: 'Updated', definition: 'Facts, sources or the timeline of a published case were updated.' },
  status_changed: { label: 'Legal status changed', definition: 'The legal status changed, for example an appeal was decided.' },
  corrected: { label: 'Corrected', definition: 'An error was corrected. The correction note says what changed.' },
  withdrawn: { label: 'Withdrawn', definition: 'The case was taken off the map.' },
};
export const STATES: EnumMap = {
  candidate: { label: 'Candidate', definition: 'Started from the monthly intake or by hand; not yet ready for review.' },
  in_review: { label: 'In review', definition: 'Waiting for a person to check it against its sources. Not public.' },
  published: { label: 'Published', definition: 'Public on the website and in the app.' },
  rejected: { label: 'Rejected', definition: 'Checked and not accepted. Not public.' },
  unpublished: { label: 'Unpublished', definition: 'Was public and has been taken off. Not public.' },
};

/** The public enums of /meta, by the names of the contract. */
export const PUBLIC_ENUMS: Record<string, EnumMap> = { sector: SECTORS, system_type: SYSTEM_TYPES, harm_types: HARM_TYPES, protected_grounds: PROTECTED_GROUNDS, legal_status: LEGAL_STATUSES, evidence_grade: EVIDENCE_GRADES,
  deployer_type: DEPLOYER_TYPES, ai_involved: AI_INVOLVED, source_type: SOURCE_TYPES, change: CHANGE_TYPES, related_kind: RELATED_KINDS };
export const enumList = (m: EnumMap) => Object.entries(m).map(([code, v]) => ({ code, label: v.label, ...(v.definition ? { definition: v.definition } : {}) }));
export const labelOf = (m: EnumMap, code: string | null | undefined) => (code == null ? null : m[code]?.label ?? code);

// ---------------------------------------------------------------- fields
/** The case fields of the specification that are plain columns (sources, timeline and related are lists of their own). */
export const TEXT_FIELDS = ['title', 'case_name', 'summary', 'what_the_system_did', 'country', 'place', 'date_start', 'date_key', 'sector', 'system_name', 'system_type', 'ai_involved', 'deployer', 'deployer_type',
  'developer', 'people_affected', 'legal_status', 'status_as_of', 'outcome', 'sanction_currency', 'subject_position', 'evidence_grade'] as const;
export const ARRAY_FIELDS = ['other_countries', 'harm_types', 'affected_groups', 'protected_grounds'] as const;
export const NUMBER_FIELDS = ['lat', 'lon', 'sanction_amount'] as const;
/** Kept for the reviewers; never returned by the public API. */
export const INTERNAL_FIELDS = ['collector_confidence', 'review_note'] as const;
export const REQUIRED_FIELDS = ['title', 'summary', 'what_the_system_did', 'country', 'date_start', 'date_key', 'sector', 'system_type', 'ai_involved', 'deployer', 'deployer_type', 'legal_status', 'status_as_of', 'evidence_grade'] as const;
export const FIELD_LABELS: Record<string, string> = {
  id: 'Case ID', key: 'Key', title: 'Title', case_name: 'Formal case name', summary: 'Summary', what_the_system_did: 'What the system did', country: 'Country code', country_name: 'Country', other_countries: 'Other countries',
  place: 'Place', lat: 'Latitude', lon: 'Longitude', date_start: 'Start (harm or deployment began)', date_key: 'Date of the key ruling, decision or report', sector: 'Sector', system_name: 'System name', system_type: 'Type of system',
  ai_involved: 'AI involved', deployer: 'Organisation that used the system', deployer_type: 'Type of organisation', developer: 'Developer or vendor', harm_types: 'Types of harm', affected_groups: 'Affected groups',
  protected_grounds: 'Protected grounds', people_affected: 'People affected (as the source states)', legal_status: 'Legal status', status_group: 'Status group', status_as_of: 'Status as of', outcome: 'Outcome',
  sanction_amount: 'Sanction amount', sanction_currency: 'Sanction currency', subject_position: 'Position of the organisation', evidence_grade: 'Evidence grade', related: 'Related', sources: 'Sources', timeline: 'Timeline',
  collector_confidence: 'Collector confidence', review_note: 'Note for the reviewer', editor_notes: 'Internal notes', hold_reason: 'Held for editorial decision', status_source_url: 'Source of the legal status', published_at: 'Published', updated_at: 'Last updated',
};
/** Columns of the Cases sheet and of /export.csv, in order. */
export const EXPORT_COLUMNS = ['id', 'title', 'case_name', 'country', 'country_name', 'other_countries', 'place', 'lat', 'lon', 'date_start', 'date_key', 'sector', 'system_name', 'system_type', 'ai_involved', 'deployer',
  'deployer_type', 'developer', 'harm_types', 'affected_groups', 'protected_grounds', 'people_affected', 'legal_status', 'status_group', 'status_as_of', 'outcome', 'sanction_amount', 'sanction_currency', 'subject_position',
  'evidence_grade', 'summary', 'what_the_system_did', 'status_source_url', 'sources_count', 'first_source_url', 'published_at', 'updated_at'];
export const CODEBOOK: [string, string][] = [
  ['Case ID', 'The permanent id of the case on the map (IM- and six characters). It does not change.'],
  ['Title', 'A neutral description of the case, in our own words.'],
  ['Formal case name', 'The name or number of the litigation or decision, where there is one.'],
  ['Country code / Country', 'Where the harm occurred (the main country), as an ISO 3166-1 code and by name.'],
  ['Place, Latitude, Longitude', 'The city or region, only where the case concerns a specific place. Empty for cases that concern a whole country.'],
  ['Start', 'When the harm or the deployment began (a year, a year and month, or a date).'],
  ['Date of the key ruling, decision or report', 'The date used to place the case on the timeline.'],
  ['Sector', 'The area of life the system was used in.'],
  ['Type of system / AI involved', 'What kind of system it was, and whether the sources describe it as AI or machine learning, as rule-based automation, or do not say.'],
  ['Organisation that used the system', 'The deployer, as the sources name it. Private individuals are never named.'],
  ['Types of harm / Protected grounds / Affected groups', 'What happened to people, on which grounds where the sources state them, and who was affected in the sources\' words.'],
  ['People affected', 'The number as the source states it, with its qualifier (for example "about 26,000 families").'],
  ['Legal status', 'How far the matter has got. Pending and settled matters are allegations; a settlement is not a finding of wrongdoing.'],
  ['Status group', 'Established (court, regulator, official inquiry, or acknowledged by the operator), alleged or pending, reported, or not upheld (the claim was rejected, no violation was found, or an earlier decision was annulled: not a finding of harm).'],
  ['Status as of', 'The date at which our sources establish the legal status.'],
  ['Outcome / Sanction', 'Fines, compensation, withdrawal of the system or changes of law, as sourced. Amounts are in the currency of the decision and are not converted. A fine that was annulled is described in the outcome and is not given as a sanction amount.'],
  ['Position of the organisation', 'What the organisation has said, for every case that is alleged, pending or reported. Optional where the matter is established or was not upheld.'],
  ['Evidence grade', 'A: an official document was retrieved. B: the official act is established through two independent secondary sources, or the case rests on a study. C: press or NGO reporting only (at least two independent outlets, or one in-depth investigation); the legal status shown is as those sources report it.'],
  ['Sources', 'Every source of the case with its type, publisher, date and what it establishes. The first source is the strongest.'],
];

// ---------------------------------------------------------------- /methodology (owner approval needed)
const CONTACT_ADDRESS = 'info@aipolicy.ai';
export const METHODOLOGY = {
  what_it_is: 'The AI Incident Map is a sourced record of documented cases in which an automated or AI system harmed people, or is alleged in legal proceedings to have done so. It is being built by aipolicy, a Swiss-based research project, as part of its Bias Registry. One entry is one case: one system, one organisation, one course of events.',
  what_it_is_not: [
    'It is not a complete list. It contains the cases we could trace to sources we opened and read. A country with more cases is not necessarily a country with more harm: it may simply publish more court and regulator decisions.',
    'It is not a judgment of our own. Each case shows how far the matter has got with a court, a regulator or an inquiry, and nothing beyond that.',
    'It is separate from the reports that people send to the Bias Registry. Those reports are confidential and are not shown here.',
  ],
  inclusion: {
    intro: 'A case is included when all of the following hold.',
    rules: [
      'The system is automated decision-making, algorithmic scoring or profiling, AI or machine learning, biometric recognition, or generative AI. Automated systems without AI are included when they made decisions about people at scale, and are marked as rule-based automation.',
      'The harm concerns people: discrimination, wrongful denial of a benefit or service, wrongful arrest, financial loss, privacy or data-protection violations through automated processing or biometric surveillance, physical harm, loss of work, and similar.',
      'The case rests on sources we retrieved and read: court rulings, regulator decisions, official inquiries and audits, the organisation\'s own statements, peer-reviewed studies, and press or civil-society reporting.',
      'Every statement in the entry (summary, numbers, dates, outcome, legal status) is supported by a listed source. Numbers are given as the source gives them.',
    ],
    excluded: ['Pure data breaches, ordinary software outages and purely hypothetical risks.', 'Cases we could not trace to at least two independent press or civil-society sources, or one in-depth investigation with documents.',
      'Records copied from other incident databases. We use such databases only to find the underlying court, regulator or press sources, which we then open.'],
  },
  wording: [
    'Summaries are written in our own words and in neutral language. We use no words of blame beyond what the deciding body found.',
    'Pending and settled matters are described as allegations ("alleges", "according to the complaint"). A settlement without admission is never described as a finding.',
    'Private individuals are not named, even where the press names them. The formal name of published litigation may appear. Organisations, public bodies and public officials acting officially are named.',
  ],
  evidence_grades: { intro: 'Every case carries an evidence grade that says what kind of source it rests on.', note: 'Cases below grade C are not included.' },
  legal_statuses: { intro: 'Every case shows its legal status and the date at which our sources establish it. The statuses fall into four groups.',
    not_upheld: 'Some matters were examined and did not end against the organisation: a court, tribunal or regulator rejected the claim, found no violation or found the system compliant, or a court annulled an earlier decision, fine or ban. We include these cases so that the record is complete, and we show them as a group of their own, "Not upheld". They are not findings of harm and are not counted as such. Where a fine was annulled, the amount is mentioned in the outcome of the case and is not listed among the sanctions.',
    note: 'Cases that are alleged or pending are reviewed at regular intervals, because appeals are decided and investigations are closed. A case whose status is older than the review interval is checked again.' },
  subject_position: 'For every case that is alleged, pending or reported (not decided by a court or regulator, not found by an official inquiry, not acknowledged by the operator), the entry records what the organisation has said, with its source. For a matter that was not upheld the position is shown where the sources give one. Where a position is required and we found no statement, the entry says so: "No public statement found in the sources consulted". We do not invent or paraphrase a position that was not made.',
  publication: 'Nothing is published automatically. Every case is checked against its sources before it appears, and every publication, edit and withdrawal is recorded with the name of the person and the time. A monthly check looks for new decisions on official feeds, tests that every source link still works and flags cases whose status needs a new look; it only prepares work for a person and publishes nothing.',
  corrections: {
    text: 'We correct errors openly. When a published case is corrected, the correction is dated and shown on the case page and in the list of changes, and it says what was changed. When a legal status changes (for example, an appeal is decided), the change is recorded with its source. A case that no longer meets the inclusion rules is withdrawn, and the withdrawal is recorded.',
  },
  right_of_reply: {
    text: `Any organisation named in a case can write to us to request a correction or to add its position. Write to ${CONTACT_ADDRESS} with the case id (for example IM-3FA9C2) and, where possible, a public source for what should be changed. We will answer, correct what is wrong, and add the organisation's position to the entry with its source.`,
    contact: CONTACT_ADDRESS,
  },
  update: {
    text: 'The map is planned to be updated once a month. Each update lists what was added, updated, corrected or withdrawn. The date of the data is shown on every page.',
    uses_ai: false,
    ai_note: 'No AI is used to select, write or publish cases.',
  },
  ids: 'Each case has a permanent id (IM- and six characters). It does not change when the case is edited.',
  licence_note: 'The summaries are our own text. Court and regulator documents belong to their publishers and are linked, not copied.',
};

// ---------------------------------------------------------------- monthly intake: feeds and keywords
interface FeedSeed { id: string; name: string; publisher: string; url: string; kind: 'rss' | 'html'; country: string | null; language: string; enabled: boolean; disabled_reason?: string }
/** Regulator and court press feeds. `enabled` records what answered from the build environment on 17 November 2026. */
export const FEED_SEEDS: FeedSeed[] = [
  { id: 'us-cfpb-newsroom', name: 'CFPB newsroom', publisher: 'Consumer Financial Protection Bureau (United States)', url: 'https://www.consumerfinance.gov/about-us/newsroom/feed/', kind: 'rss', country: 'US', language: 'en', enabled: true },
  { id: 'us-doj-press', name: 'US Department of Justice press releases', publisher: 'US Department of Justice', url: 'https://www.justice.gov/news/rss?type=press_release', kind: 'rss', country: 'US', language: 'en', enabled: true },
  { id: 'us-eeoc-newsroom', name: 'EEOC newsroom', publisher: 'US Equal Employment Opportunity Commission', url: 'https://www.eeoc.gov/rss/newsroom', kind: 'rss', country: 'US', language: 'en', enabled: true },
  { id: 'ca-opc-news', name: 'OPC news and announcements', publisher: 'Office of the Privacy Commissioner of Canada', url: 'https://www.priv.gc.ca/en/rss/news/', kind: 'rss', country: 'CA', language: 'en', enabled: true },
  { id: 'eu-edpb-news', name: 'EDPB news', publisher: 'European Data Protection Board', url: 'https://www.edpb.europa.eu/rss.xml', kind: 'rss', country: null, language: 'en', enabled: true },
  { id: 'eu-cjeu-press', name: 'Court of Justice of the EU: press releases', publisher: 'Court of Justice of the European Union', url: 'https://curia.europa.eu/site/rss.jsp?lang=en', kind: 'rss', country: null, language: 'en', enabled: true },
  { id: 'fr-cnil', name: 'CNIL actualités', publisher: 'CNIL (France)', url: 'https://www.cnil.fr/fr/rss.xml', kind: 'rss', country: 'FR', language: 'fr', enabled: true },
  { id: 'fr-cnil-en', name: 'CNIL news (English)', publisher: 'CNIL (France)', url: 'https://www.cnil.fr/en/rss.xml', kind: 'rss', country: 'FR', language: 'en', enabled: true },
  { id: 'nl-ap', name: 'Autoriteit Persoonsgegevens: actueel', publisher: 'Autoriteit Persoonsgegevens (Netherlands)', url: 'https://www.autoriteitpersoonsgegevens.nl/rss.xml', kind: 'rss', country: 'NL', language: 'nl', enabled: true },
  { id: 'se-imy', name: 'IMY nyheter', publisher: 'Integritetsskyddsmyndigheten (Sweden)', url: 'https://www.imy.se/nyheter/rss/', kind: 'rss', country: 'SE', language: 'sv', enabled: true },
  { id: 'au-accc-media', name: 'ACCC media releases', publisher: 'Australian Competition and Consumer Commission', url: 'https://www.accc.gov.au/rss/media_releases.xml', kind: 'rss', country: 'AU', language: 'en', enabled: true },
  { id: 'noyb', name: 'noyb news', publisher: 'noyb (European Center for Digital Rights)', url: 'https://noyb.eu/en/rss', kind: 'rss', country: null, language: 'en', enabled: true },
  { id: 'uk-ico-enforcement', name: 'ICO enforcement action', publisher: 'Information Commissioner\'s Office (United Kingdom)', url: 'https://ico.org.uk/action-weve-taken/enforcement/', kind: 'html', country: 'GB', language: 'en', enabled: false,
    disabled_reason: 'The ICO\'s RSS addresses answered HTTP 404 on 17 November 2026, and its enforcement and news pages build their lists with scripts, so no items can be read from the page. Check by hand.' },
  { id: 'it-garante-stampa', name: 'Garante privacy: stampa e comunicazione', publisher: 'Garante per la protezione dei dati personali (Italy)', url: 'https://www.garanteprivacy.it/home/stampa-comunicazione', kind: 'html', country: 'IT', language: 'it', enabled: true },
  { id: 'ie-dpc-news', name: 'DPC latest news', publisher: 'Data Protection Commission (Ireland)', url: 'https://www.dataprotection.ie/en/news-media/latest-news', kind: 'html', country: 'IE', language: 'en', enabled: true },
  { id: 'ch-edoeb-medien', name: 'EDÖB Medienmitteilungen', publisher: 'Eidgenössischer Datenschutz- und Öffentlichkeitsbeauftragter (Switzerland)', url: 'https://www.edoeb.admin.ch/de/medienmitteilungen', kind: 'html', country: 'CH', language: 'de', enabled: true },
  { id: 'us-ftc-press', name: 'FTC press releases', publisher: 'US Federal Trade Commission', url: 'https://www.ftc.gov/feeds/press-release.xml', kind: 'rss', country: 'US', language: 'en', enabled: false,
    disabled_reason: 'ftc.gov answered HTTP 404 to every address tried from the build environment on 17 November 2026 (the site appears to refuse automated readers). Try again from the server, or check by hand.' },
  { id: 'au-oaic-news', name: 'OAIC news and media', publisher: 'Office of the Australian Information Commissioner', url: 'https://www.oaic.gov.au/news/media-centre', kind: 'html', country: 'AU', language: 'en', enabled: false,
    disabled_reason: 'oaic.gov.au answered HTTP 403 with a browser challenge on 17 November 2026. It cannot be read automatically; check by hand.' },
  { id: 'eu-edps-press', name: 'EDPS press releases', publisher: 'European Data Protection Supervisor', url: 'https://www.edps.europa.eu/press-publications/press-news/press-releases_en', kind: 'html', country: null, language: 'en', enabled: false,
    disabled_reason: 'edps.europa.eu answered HTTP 403 on 17 November 2026. It cannot be read automatically; check by hand.' },
  // Phase 3 research, batch 1 (8 Dec 2026): official sources the Incident Map research read that were not yet feeds. Read with the
  // written search rules INC-1..INC-6 (api/data/research-2026-12/p3-incidents/SEARCH-RULES.md); all answered HTTP 200 on 8 Dec 2026.
  { id: 'us-ntsb-press', name: 'NTSB news releases', publisher: 'National Transportation Safety Board (United States)', url: 'https://www.ntsb.gov/news/press-releases/Pages/default.aspx', kind: 'html', country: 'US', language: 'en', enabled: true },
  { id: 'us-ntsb-investigations', name: 'NTSB investigations', publisher: 'National Transportation Safety Board (United States)', url: 'https://www.ntsb.gov/investigations/Pages/default.aspx', kind: 'html', country: 'US', language: 'en', enabled: true },
  { id: 'us-nhtsa-odi', name: 'NHTSA defect investigations and recalls (action numbers)', publisher: 'National Highway Traffic Safety Administration (United States)', url: 'https://api.nhtsa.gov/safetyIssues/byNhtsaId?nhtsaId=PE26007', kind: 'html', country: 'US', language: 'en', enabled: false,
    disabled_reason: 'Not a list: NHTSA\'s own interface answers one action number at a time (PE, EA, AQ, RQ + year + number), and www.nhtsa.gov answered HTTP 403 on 8 December 2026. Read by a person in the monthly research run: each new action number, keeping those about driving automation (search rule INC-1).' },
  { id: 'us-id-ag-news', name: 'Idaho Attorney General: newsroom', publisher: 'Office of the Idaho Attorney General', url: 'https://www.ag.idaho.gov/newsroom/', kind: 'html', country: 'US', language: 'en', enabled: true },
  { id: 'us-ne-ag-news', name: 'Nebraska Attorney General: news', publisher: 'Nebraska Attorney General', url: 'https://ago.nebraska.gov/news', kind: 'html', country: 'US', language: 'en', enabled: true },
  { id: 'us-wv-ag-news', name: 'West Virginia Attorney General: news', publisher: 'West Virginia Attorney General', url: 'https://ago.wv.gov/news', kind: 'html', country: 'US', language: 'en', enabled: true },
  { id: 'us-ia-ag-news', name: 'Iowa Attorney General: newsroom', publisher: 'Iowa Attorney General', url: 'https://www.iowaattorneygeneral.gov/newsroom', kind: 'html', country: 'US', language: 'en', enabled: true },
  // Deep research round 2 (8 Dec 2026): official listings the research read that were not yet feeds (search rules INC-3, INC-4, INC-7).
  // Answered HTTP 200 on 8 Dec 2026; switched off until tested as feeds (read by a person meanwhile).
  { id: 'ca-opc-findings-businesses', name: 'OPC findings: investigations into businesses', publisher: 'Office of the Privacy Commissioner of Canada', url: 'https://www.priv.gc.ca/en/opc-actions-and-decisions/investigations/investigations-into-businesses/', kind: 'html', country: 'CA', language: 'en', enabled: false,
    disabled_reason: 'Added by deep research round 2 (8 Dec 2026): read by a person under search rule INC-3/INC-4 (api/data/research-2026-12/p3-incidents/SEARCH-RULES.md); not yet tested as an automatic feed.' },
  { id: 'nl-crm-oordelen', name: 'College voor de Rechten van de Mens: oordelen', publisher: 'College voor de Rechten van de Mens (Netherlands)', url: 'https://oordelen.mensenrechten.nl/oordelen', kind: 'html', country: 'NL', language: 'nl', enabled: false,
    disabled_reason: 'Added by deep research round 2 (8 Dec 2026): read by a person under search rule INC-3/INC-4 (api/data/research-2026-12/p3-incidents/SEARCH-RULES.md); not yet tested as an automatic feed.' },
  { id: 'au-ovic-regulatory-action', name: 'OVIC regulatory action', publisher: 'Office of the Victorian Information Commissioner (Australia)', url: 'https://ovic.vic.gov.au/regulatory-action/', kind: 'html', country: 'AU', language: 'en', enabled: false,
    disabled_reason: 'Added by deep research round 2 (8 Dec 2026): read by a person under search rule INC-3/INC-4 (api/data/research-2026-12/p3-incidents/SEARCH-RULES.md); not yet tested as an automatic feed.' },
  { id: 'br-anpd-noticias', name: 'ANPD notícias', publisher: 'Autoridade Nacional de Proteção de Dados (Brazil)', url: 'https://www.gov.br/anpd/pt-br/assuntos/noticias', kind: 'html', country: 'BR', language: 'pt', enabled: false,
    disabled_reason: 'Added by deep research round 2 (8 Dec 2026): read by a person under search rule INC-3/INC-4 (api/data/research-2026-12/p3-incidents/SEARCH-RULES.md); not yet tested as an automatic feed.' },
];
/** Keyword rules of the intake: an item is kept when its title or summary contains one of these (case-insensitive, whole words where the word is short). */
export const DEFAULT_KEYWORDS = [
  // English
  'algorithm', 'algorithmic', 'automated decision', 'automated decision-making', 'automated processing', 'artificial intelligence', 'AI', 'machine learning', 'facial recognition', 'face recognition', 'biometric', 'profiling',
  'chatbot', 'generative AI', 'deepfake', 'predictive policing', 'credit scoring', 'automated system', 'robodebt', 'scoring',
  // search rule INC-1 (Phase 3 research, 8 Dec 2026): vehicle automation, for the NTSB and NHTSA feeds
  'driving automation', 'automated driving', 'self-driving', 'driverless', 'autonomous vehicle', 'driver assistance', 'Autopilot',
  // French
  'algorithme', 'intelligence artificielle', 'reconnaissance faciale', 'biométrique', 'biométrie', 'profilage', 'décision automatisée',
  // German
  'Algorithmus', 'künstliche Intelligenz', 'Gesichtserkennung', 'biometrisch', 'automatisierte Entscheidung', 'KI',
  // Dutch
  'algoritme', 'kunstmatige intelligentie', 'gezichtsherkenning', 'biometrische', 'geautomatiseerde besluitvorming', 'profilering',
  // Italian
  'algoritmo', 'intelligenza artificiale', 'riconoscimento facciale', 'biometrico', 'biometrici', 'profilazione', 'decisione automatizzata',
  // Spanish
  'inteligencia artificial', 'reconocimiento facial', 'biométrico', 'decisión automatizada', 'elaboración de perfiles',
  // Swedish
  'algoritm', 'artificiell intelligens', 'ansiktsigenkänning', 'biometri', 'automatiserat beslut',
];
/** Months between two periodic reviews of a case, per status group (M2.1; settings "incidents.settings".reviewMonths). */
export type ReviewMonths = Record<StatusGroupCode, number>;
export const DEFAULT_REVIEW_MONTHS: ReviewMonths = { alleged_or_pending: 6, established: 12, reported: 12, not_upheld: 24 };
export interface IncidentSettings { keywords: string[]; statusReviewMonths: number; linkGapMs: number; reviewMonths: ReviewMonths; duplicateWindowDays: number }
export const DEFAULT_SETTINGS: IncidentSettings = { keywords: DEFAULT_KEYWORDS, statusReviewMonths: 6, linkGapMs: 1500, reviewMonths: DEFAULT_REVIEW_MONTHS, duplicateWindowDays: 180 };

/** Enums, labels and field names for the admin panel (also written into the snapshot as demo-meta.json for the panel's demo build). */
export function adminMeta(editable: string[] = []) {
  return {
    enums: { sector: enumList(SECTORS), system_type: enumList(SYSTEM_TYPES), ai_involved: enumList(AI_INVOLVED), deployer_type: enumList(DEPLOYER_TYPES), harm_types: enumList(HARM_TYPES), protected_grounds: enumList(PROTECTED_GROUNDS),
      legal_status: enumList(LEGAL_STATUSES).map((s) => ({ ...s, group: statusGroupOf(s.code) })), evidence_grade: enumList(EVIDENCE_GRADES), source_type: enumList(SOURCE_TYPES), related_kind: enumList(RELATED_KINDS),
      collector_confidence: enumList(CONFIDENCE), state: enumList(STATES), change: enumList(CHANGE_TYPES) },
    status_groups: STATUS_GROUPS, fields: FIELD_LABELS, required: [...REQUIRED_FIELDS, 'harm_types'], editable,
  };
}
