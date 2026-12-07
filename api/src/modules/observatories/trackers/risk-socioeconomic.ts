// The trackers of AI Risk Intelligence (API slug ai-risk; part "Risk" of the AI Safety & Risk Observatory) and AI
// Socioeconomic Impact (API slug ai-socioeconomic; the AI & Society Observatory; Phase 1 regrouping, 7 Dec 2026) — step 2 of the observatories as products
// (owner decisions of 1 Dec 2026: products, not databases; no repetition; maintainable; no garbage; organise and analyse;
// docs/OBSERVATORIES.md §29–§30). Definitions only: registry.ts places them in the two products; query.ts turns them into
// SQL. All public wording is DRAFT.
//
// No repetition: incidents that harm people are AI Incident Map cases — the register COUNTS and LINKS them (by the written
// harm mapping below), never copies them; what an assessment says about a risk is held once (a register statement pointing to
// the assessment); a study's bibliographic record is its Research Publications record (the evidence tracker reads it, never
// copies it); the survey and statistics trackers hold values that exist nowhere else on the platform.
import type { VocabMap } from '../../observatory/types.js';
import type { ChartSpec, HeadlineSpec, KeyQuestion, ObservatoryProduct, TrackerDef } from './types.js';
import { HARM_TO_RISK } from '../taxonomy.js';
import { rpDateSql } from './dates.js';
import { RISK_REGISTER_CATEGORIES, EVIDENCE_LEVELS, STATEMENT_ROLES, SECURITY_SOURCE_KINDS, ACTOR_TYPES, TECHNIQUES, INCIDENT_STATUS, ISSUER_TYPES, ASSESSMENT_TYPES } from '../../datasets/ai-risk/definition.js';
import { CURATED_AS_OF as RISK_AS_OF } from '../../datasets/ai-risk/curated.js';
import { METHODS, OUTCOMES, FINDING_BASIS } from '../../datasets/socioeconomic/definition.js';
import { CURATED_AS_OF as SOCIO_AS_OF, EUROSTAT_SERIES, PEW_COUNTRIES, SURVEYS } from '../../datasets/socioeconomic/curated.js';

const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;
const RISK_CB = RISK_REGISTER_CATEGORIES as VocabMap;

// ------------------------------------------------------------------ AI Risk Intelligence (2.3)
/** Incident Map harm types counted for a register category: the observatories' own mapping (taxonomy.ts HARM_TO_RISK; every
 *  Incident Map case is also "malfunctions and failures"), plus privacy ← privacy or data-protection violation. */
export const REGISTER_HARMS: Record<string, string[]> = { privacy: ['privacy_or_data_protection_violation'] };
for (const [harm, cats] of Object.entries(HARM_TO_RISK)) for (const c of cats) (REGISTER_HARMS[c] ??= []).push(harm);
const IM_MATCH = `CASE t.category WHEN 'incidents_failures' THEN true ${Object.entries(REGISTER_HARMS).map(([c, hs]) => `WHEN ${lit(c)} THEN c.harm_types && ARRAY[${hs.map(lit).join(',')}]::text[]`).join(' ')} ELSE false END`;
const IM_COUNT = `(SELECT count(*)::int FROM im_cases c WHERE c.state = 'published' AND (${IM_MATCH}))`;
const IM_HREF = `CASE t.category WHEN 'incidents_failures' THEN '/registry/incident-map/cases/' ${Object.entries(REGISTER_HARMS).map(([c, hs]) => `WHEN ${lit(c)} THEN '/registry/incident-map/cases/?harm=${hs[0]}'`).join(' ')} END`;

const REGISTER: TrackerDef = {
  observatory: 'ai-risk', key: 'register', label: 'Risk register', evidence: true, display: 'risk_register',
  description: 'DRAFT — A catalogue of AI risk categories. For each: how an official source defines it, what official assessments say about it in their own words, and the evidence level those words support — documented events, potential risk or speculative scenario — kept apart. Related Incident Map cases are counted and linked, never copied.',
  dataset: 'ai-risk-register', table: 'arr_statements',
  scopeText: 'Every AI Risk Register statement: definitions and assessment statements from a curated list of official assessments, each re-checked word for word against its source every month.',
  view: 'table', title: `o.title`, date: `t.source_date`,
  fields: [
    { key: 'quote', label: 'In the source\'s words', sql: `t.quote`, kind: 'text', link: 'source_url', note: 'Quoted exactly from the source.' },
    { key: 'category', label: 'Risk category', sql: `t.category`, kind: 'enum', codebook: RISK_CB },
    { key: 'role', label: 'Kind of statement', sql: `t.role`, kind: 'enum', codebook: STATEMENT_ROLES },
    { key: 'how', label: 'The document', sql: `CASE t.role WHEN 'definition' THEN 'defines' ELSE 'assesses' END`, kind: 'enum',
      codebook: { defines: { label: 'Defines', definition: 'The official document defines the risk category.' }, assesses: { label: 'Assesses', definition: 'The official document says what is known about the risk (with an evidence level).' } } },
    { key: 'date_basis', label: 'How the source date is known', sql: `t.source_date_basis`, kind: 'text' },
    { key: 'level', label: 'Evidence level', sql: `t.evidence_level`, kind: 'enum', codebook: EVIDENCE_LEVELS,
      note: 'What the source\'s words support, by the written rule; decided by the person who approves the statement. Not a measure of likelihood or severity.' },
    { key: 'source', label: 'Source', sql: `t.source_title`, kind: 'text' },
    { key: 'publisher', label: 'Publisher', sql: `t.source_publisher`, kind: 'text' },
    { key: 'date', label: 'Date of the source', sql: `t.source_date`, kind: 'date' },
    { key: 'locator', label: 'Where in the source', sql: `t.locator`, kind: 'text' },
    { key: 'licence', label: 'Licence of the source', sql: `t.source_licence`, kind: 'text' },
    { key: 'assessment', label: 'Assessment (risk-assessments tracker)', sql: `(SELECT a.title FROM obs_records a WHERE a.id = t.assessment_id)`, kind: 'text' },
    { key: 'incident_map', label: 'AI Incident Map cases (published) in this category', sql: IM_COUNT, kind: 'number',
      note: 'Counted by the written harm mapping (every Incident Map case counts as malfunctions and failures; discrimination; privacy and data protection). The cases stay in the Incident Map: follow the link.' },
    { key: 'incident_map_url', label: 'Open the Incident Map cases', sql: IM_HREF, kind: 'url' },
    { key: 'source_url', label: 'Source address', sql: `t.source_url`, kind: 'url' },
  ],
  columns: ['quote', 'category', 'level', 'source', 'date'],
  filters: [{ field: 'category', kind: 'enum' }, { field: 'level', kind: 'enum' }, { field: 'role', kind: 'enum' }],
  search: [`t.quote`, `t.source_title`, `t.source_publisher`],
  sorts: { category: { label: 'Category (A–Z)', sql: `t.category`, dir: 'asc' }, date: { label: 'Date of the source (newest first)', sql: `t.source_date`, dir: 'desc' } },
  defaultSort: 'category',
  notes: ['DRAFT — Documented events: the source says the harm or misuse has occurred. Potential risk: it can or could occur, without real-world occurrence reported. Speculative scenario: a hypothesised scenario, or experts disagree whether it is possible. A speculative scenario is never shown as a fact.',
    'DRAFT — A category\'s level on the cards is the strongest level among its approved statements (documented events, then potential risk, then speculative scenario) — a written rule over what is shown, never a score.'],
  inclusion: ['DRAFT — Sources: official national or international assessments and frameworks (governments, public agencies, international bodies, government-mandated scientific reports). Company blogs, press articles and opinion pieces are not sources of the register.',
    'DRAFT — A statement is included only when it names one register category explicitly and its words are still on the official source (checked every month).',
    'DRAFT — One definition per category; assessment statements only where the words support an evidence level by the written rule.'],
  upkeep: { path: 'collector_and_manual', sources: ['int-ai-risk-curated-sources'], load: { items: '0–6 statements a month (when an official assessment is published); every statement re-checked automatically', minutes: 30 },
    onBreak: 'A source that cannot be read, or whose quoted words changed, is noted in the collection run and shown in the admin\'s source health; the statement is not proposed again until a person checks it. The page states the date of the last check.',
    maintainer: 'An analyst of the observatories (admin: AI Safety & Risk Observatory → Risk → Approvals; AI Risk Register → Records), who adds statements of new assessments to ai-risk/curated.ts or in the admin.',
    pointInTime: { asOf: RISK_AS_OF, reviewAfterDays: 120 } },
};

const INCIDENTS: TrackerDef = {
  observatory: 'ai-risk', key: 'incidents', label: 'Security incidents & attacks', evidence: true,
  description: 'DRAFT — Documented attacks on AI systems and misuse of AI systems, as authoritative public sources report them: developers\' threat reports on operations they disrupted, government security advisories and MITRE ATLAS case studies of real-world incidents. Date, actor as stated, technique, affected system and status, with the source\'s words.',
  dataset: 'ai-security-incidents', table: 'asi_incidents',
  scopeText: 'Every AI Security Incidents item: MITRE ATLAS case studies of type "Incident", developer threat reports whose title matches the written misuse rule, and curated government advisories.',
  view: 'table', title: `o.title`, date: `t.reported_on`,
  fields: [
    { key: 'quote', label: 'In the source\'s words', sql: `t.source_quote`, kind: 'text', link: 'source_url', note: 'Quoted from the report (for a developer\'s report, its title).' },
    { key: 'issuer', label: 'Reported by', sql: `t.issuer`, kind: 'text' },
    { key: 'kind', label: 'Kind of source', sql: `t.source_kind`, kind: 'enum', codebook: SECURITY_SOURCE_KINDS },
    { key: 'date', label: 'Reported', sql: `t.reported_on`, kind: 'date' },
    { key: 'year', label: 'Year reported', sql: `left(t.reported_on, 4)`, kind: 'enum' },
    { key: 'activity_date', label: 'Activity (as the source dates it)', sql: `t.activity_date`, kind: 'date' },
    { key: 'actor', label: 'Actor (as stated)', sql: `t.actor_stated`, kind: 'text' },
    { key: 'actor_type', label: 'Kind of actor', sql: `t.actor_type`, kind: 'enum', codebook: ACTOR_TYPES, note: 'As the source attributes it; an attribution the source does not establish is marked alleged.' },
    { key: 'techniques', label: 'Techniques', sql: `t.techniques`, kind: 'enum_list', codebook: TECHNIQUES, note: 'Proposed by written rules from the source (for ATLAS, from the techniques the case study employs); checked against the source before publication.' },
    { key: 'categories', label: 'Risk categories', sql: `t.categories`, kind: 'enum_list', codebook: RISK_CB },
    { key: 'system', label: 'Affected AI system (as stated)', sql: `t.affected_system`, kind: 'text' },
    { key: 'status', label: 'Status', sql: `t.status`, kind: 'enum', codebook: INCIDENT_STATUS },
    { key: 'atlas', label: 'MITRE ATLAS case study', sql: `t.atlas_id`, kind: 'text' },
    { key: 'date_basis', label: 'How the dates are known', sql: `t.date_basis`, kind: 'text', note: 'Dates are kept at the precision the source gives (a year, a month or a day).' },
    { key: 'evidence_status', label: 'How the source knows', sql: `CASE t.source_kind WHEN 'developer_threat_report' THEN 'announced_by_actor' WHEN 'government_advisory' THEN 'official_record' ELSE 'reported_by_third_party' END`, kind: 'enum', codebook: ['observatory-developments', 'evidence_status'] },
    { key: 'source_url', label: 'Source', sql: `t.source_url`, kind: 'url' },
  ],
  columns: ['quote', 'issuer', 'date', 'actor_type', 'techniques', 'status'],
  filters: [{ field: 'kind', kind: 'enum' }, { field: 'actor_type', kind: 'enum' }, { field: 'techniques', kind: 'enum_list' }, { field: 'categories', kind: 'enum_list' }, { field: 'status', kind: 'enum' }],
  search: [`t.source_quote`, `t.issuer`, `t.actor_stated`, `t.affected_system`, `o.title`],
  sorts: { date: { label: 'Reported (newest first)', sql: `t.reported_on`, dir: 'desc' }, issuer: { label: 'Reported by (A–Z)', sql: `lower(t.issuer)`, dir: 'asc' } },
  defaultSort: 'date',
  notes: ['DRAFT — What the source reports, with its words. "Reported as having happened" means the source says so (e.g. it disrupted the operation); aipolicy does not verify it independently.',
    'DRAFT — Counts are counts of public reports, not of attacks. Harms to identified people are cases of the AI Incident Map and are not repeated here.'],
  inclusion: ['DRAFT — Only authoritative public sources: developers\' own threat-intelligence reports on misuse of their systems (OpenAI, Anthropic, Microsoft, Google Threat Intelligence Group), government security advisories, and MITRE ATLAS case studies of type "Incident".',
    'DRAFT — A developer\'s post is proposed only when its title matches the written misuse rule (it reports misuse, an operation or a threat actor); for the Google threat-intelligence blog the title must also name AI. ATLAS exercises and research are left out.',
    'DRAFT — Never proposed twice: a monthly roll-up is left out when the same issuer published separate case pages that month, and a report already used by an ATLAS case study or as a source of an Incident Map case is not created again.'],
  upkeep: { path: 'collector_and_manual', sources: ['int-mitre-atlas-data', 'openai', 'anthropic', 'microsoft-ai', 'google-gtig-blog', 'int-ai-risk-curated-sources'],
    load: { items: '3–10 reports a month (ATLAS releases, developers\' case pages); government advisories added by a person', minutes: 45 },
    onBreak: 'A source that fails (an ATLAS release that cannot be read, a feed that answers an error) is recorded in the collection run and shown in the admin\'s source health with its last success; nothing is created from it. The page shows the date of the last collection.',
    maintainer: 'An analyst of the observatories (admin: AI Safety & Risk Observatory → Risk → Approvals; AI Security Incidents & Attacks → Records). The analyst completes actor, technique and system from the report before publishing.' },
  feed: { kind: 'incident', label: 'Security incident report', quote: 'first_source_title' },
};

const ASSESSMENTS: TrackerDef = {
  observatory: 'ai-risk', key: 'assessments', label: 'Official risk assessments', evidence: true,
  description: 'DRAFT — Official national and international assessments of AI risks: who issued them, when, what kind of document, and which risk categories they cover. What each says about a risk is in the risk register, in its own words.',
  dataset: 'ai-risk-assessments', table: 'ara_assessments',
  scopeText: 'Every AI Risk Assessments item: a curated list of official assessments, each re-checked against its official page every month; new assessments are added by a person.',
  view: 'table', title: `o.title`, date: `t.published_on`,
  fields: [
    { key: 'title', label: 'Assessment', sql: `o.title`, kind: 'text', link: 'source_url' },
    { key: 'issuer', label: 'Issued by', sql: `t.issuer`, kind: 'text' },
    { key: 'issuer_type', label: 'Kind of issuer', sql: `t.issuer_type`, kind: 'enum', codebook: ISSUER_TYPES },
    { key: 'type', label: 'Kind of document', sql: `t.document_type`, kind: 'enum', codebook: ASSESSMENT_TYPES },
    { key: 'type_label', label: 'Kind of document (name)', sql: `CASE t.document_type ${Object.entries(ASSESSMENT_TYPES).map(([k, v]) => `WHEN ${lit(k)} THEN ${lit(v.label)}`).join(' ')} END`, kind: 'text' },
    { key: 'scope', label: 'National or international', sql: `CASE WHEN t.issuer_type IN ('national_government','government_agency') THEN 'national' ELSE 'international' END`, kind: 'enum',
      codebook: { national: { label: 'National (a government or its agency)' }, international: { label: 'International (an international body or panel)' } } },
    { key: 'date', label: 'Published', sql: `t.published_on`, kind: 'date' },
    { key: 'risks', label: 'Risks assessed', sql: `t.risks_covered`, kind: 'enum_list', codebook: RISK_CB, note: 'The categories of its assessment statements in the risk register.' },
    { key: 'defined', label: 'Risks defined', sql: `t.risks_defined`, kind: 'enum_list', codebook: RISK_CB, note: 'The categories it defines (its definition statements in the risk register).' },
    { key: 'date_basis', label: 'How the date is known', sql: `t.date_basis`, kind: 'text' },
    { key: 'quote', label: 'In the document\'s words', sql: `t.source_quote`, kind: 'text' },
    { key: 'licence', label: 'Licence', sql: `t.licence_stated`, kind: 'text' },
    { key: 'source_url', label: 'Official page', sql: `t.source_url`, kind: 'url' },
    { key: 'evidence_status', label: 'How the source knows', sql: `'official_record'`, kind: 'enum', codebook: ['observatory-developments', 'evidence_status'] },
  ],
  columns: ['title', 'issuer', 'date', 'type', 'risks', 'defined'],
  filters: [{ field: 'issuer_type', kind: 'enum' }, { field: 'type', kind: 'enum' }, { field: 'risks', kind: 'enum_list' }],
  search: [`o.title`, `t.issuer`, `t.source_quote`],
  sorts: { date: { label: 'Published (newest first)', sql: `t.published_on`, dir: 'desc' }, issuer: { label: 'Issued by (A–Z)', sql: `lower(t.issuer)`, dir: 'asc' } },
  defaultSort: 'date',
  notes: ['DRAFT — Official documents only. aipolicy lists what they cover; it does not grade assessments or their conclusions.'],
  inclusion: ['DRAFT — A national or international assessment, threat assessment, risk framework or declaration issued by a government, a public agency, an international body or a government-mandated scientific panel, that assesses AI risks in its own text.',
    'DRAFT — Included with at least one register statement quoted from it; re-checked against its official page every month.'],
  upkeep: { path: 'collector_and_manual', sources: ['int-ai-risk-curated-sources', 'int-ai-safety-report', 'eu-enisa'], load: { items: '0–2 a month', minutes: 20 },
    onBreak: 'An official page that cannot be read, or whose quoted words changed, is noted in the collection run and the admin\'s source health; the page states the date of the last check.',
    maintainer: 'An analyst of the observatories (admin: AI Safety & Risk Observatory → Risk → Approvals; AI Risk Assessments → Records).',
    pointInTime: { asOf: RISK_AS_OF, reviewAfterDays: 120 } },
  feed: { kind: 'framework_or_policy', label: 'Official assessment', quote: 'first_source_title' },
};

const RISK_CHARTS: ChartSpec[] = [
  { id: 'risk_matrix', label: 'Risk register: what official assessments document, by category and evidence level', kind: 'matrix', tracker: 'register', group: 'category', column: 'level', where: `t.role = 'assessment'`,
    rule: 'DRAFT — One row per risk category, one column per evidence level: each cell counts the assessment statements of the register whose words support that level (documented events: the source says it has happened; potential risk: it can or could happen; speculative scenario: hypothesised, or experts disagree). A count of quoted statements — not a measure of likelihood or severity, never a score.' },
  { id: 'incidents_by_year', label: 'Security incident reports over time, by risk category', kind: 'matrix', tracker: 'incidents', group: 'categories', column: 'year', years: true,
    rule: 'DRAFT — One row per risk category, one column per year the report was published (every year in the range, empty years shown): the number of reports of the tracker (a report can name several categories). Counts of public reports, not of attacks.' },
  { id: 'incidents_tech_actor', label: 'Techniques of documented misuse, by kind of actor', kind: 'matrix', tracker: 'incidents', group: 'techniques', column: 'actor_type',
    rule: 'DRAFT — One row per technique, one column per kind of actor as the source attributes it: the number of reports (a report can name several techniques). Counts of public reports, not of attacks; attributions are the sources\' own.' },
  { id: 'assessments_timeline', label: 'Official risk assessments over time', kind: 'dots', tracker: 'assessments', group: 'type_label', series: 'scope', months: 48,
    rule: 'DRAFT — Each official assessment is one dot at its publication date, on the row of its kind of document, coloured by whether a national or an international body issued it.' },
  { id: 'assessments_coverage', label: 'Which risks official documents define and assess', kind: 'matrix', tracker: 'register', group: 'category', column: 'how',
    rule: 'DRAFT — One row per risk category: the statements of official documents in the register that define it, and those that assess it (say what is known about it, with an evidence level). A framework such as NIST AI 600-1 defines categories without assessing them. A count of quoted statements, not of importance.' },
];
const RISK_HEADLINES: HeadlineSpec[] = [
  { id: 'documented_categories', label: 'Categories with documented events', tracker: 'register', kind: 'distinct', field: 'category', where: `t.role = 'assessment' AND t.evidence_level = 'documented_events'`,
    basis: 'DRAFT — Risk categories with at least one official statement that the harm or misuse has occurred (of the 12 categories of the register).' },
  { id: 'speculative_share', label: 'Statements describing speculative scenarios', tracker: 'register', kind: 'share', scope: `t.role = 'assessment'`, where: `t.evidence_level = 'speculative_scenario'`,
    basis: 'DRAFT — Assessment statements whose source presents the risk as a hypothesised scenario or says experts disagree, out of all assessment statements.' },
  { id: 'incident_reports', label: 'Security incident reports', tracker: 'incidents', kind: 'count', basis: 'DRAFT — Reports of misuse of and attacks on AI systems from developers, governments and MITRE ATLAS (counts of reports, not of attacks).' },
  { id: 'state_linked', label: 'Reports naming state-linked actors', tracker: 'incidents', kind: 'share', where: `t.actor_type = 'state_linked'`, basis: 'DRAFT — As the reporting source attributes it.' },
  { id: 'assessments', label: 'Official assessments', tracker: 'assessments', kind: 'count', basis: 'DRAFT — National and international official assessments of AI risks in the tracker.' },
];
const RISK_QUESTIONS: KeyQuestion[] = [
  { id: 'risk-evidence-levels', question: 'DRAFT — Which AI risk categories rest on documented events, and which on potential risks or speculative scenarios?', charts: ['risk_matrix'], headlines: ['documented_categories', 'speculative_share'],
    method: 'DRAFT — Each official statement is classified by a written rule (documented events / potential risk / speculative scenario) and the classification is confirmed by the person who approves it. The matrix counts statements per category and level; a category\'s level is the strongest level among its statements. No AI, no score.' },
  { id: 'risk-misuse', question: 'DRAFT — What misuse of AI systems and attacks on them are documented, by whom, and with which techniques?', charts: ['incidents_tech_actor', 'incidents_by_year'], headlines: ['incident_reports', 'state_linked'],
    method: 'DRAFT — Public reports of authoritative sources, coded by written rules (actor as the source attributes it; techniques from the report or the ATLAS case study) and checked against the source before publication. Counts are of reports, not of attacks.' },
  { id: 'risk-assessments', question: 'DRAFT — Which risks do official assessments cover, and how has that changed over time?', charts: ['assessments_timeline', 'assessments_coverage'], headlines: ['assessments'],
    method: 'DRAFT — What a document covers is read from its quoted statements in the register: the categories it defines and those it assesses; the timeline places each document at its publication date.' },
];

export function riskProduct(related: ObservatoryProduct['related']): ObservatoryProduct {
  return { key: 'ai-risk', stage: 'active', tagline: 'DRAFT — Which AI risks are documented, which are potential and which are speculative — kept apart, each in an official source\'s own words.',
    trackers: [REGISTER, INCIDENTS, ASSESSMENTS], charts: RISK_CHARTS, headlines: RISK_HEADLINES, leadChart: 'risk_matrix', planned: [],
    feedKinds: ['incident', 'evaluation', 'framework_or_policy'], related, questions: RISK_QUESTIONS };
}

// ------------------------------------------------------------------ AI Socioeconomic Impact (2.5)
/** ISO codes of the countries studied → names ("XX": a cross-country or global study). */
export const COUNTRY_NAMES: VocabMap = Object.fromEntries(Object.entries({ not_stated: 'Not stated', XX: 'Cross-country', US: 'United States', GB: 'United Kingdom', DE: 'Germany', FR: 'France', IT: 'Italy', ES: 'Spain', NL: 'Netherlands', DK: 'Denmark', SE: 'Sweden', NO: 'Norway', FI: 'Finland', PL: 'Poland', PT: 'Portugal', IE: 'Ireland', BE: 'Belgium', AT: 'Austria', CH: 'Switzerland', CA: 'Canada', MX: 'Mexico', BR: 'Brazil', CL: 'Chile', CO: 'Colombia', AR: 'Argentina', CN: 'China', JP: 'Japan', KR: 'South Korea', IN: 'India', ID: 'Indonesia', VN: 'Vietnam', PH: 'Philippines', TR: 'Türkiye', IL: 'Israel', NG: 'Nigeria', KE: 'Kenya', GH: 'Ghana', ZA: 'South Africa', EG: 'Egypt', AU: 'Australia', NZ: 'New Zealand', EE: 'Estonia', GR: 'Greece', HU: 'Hungary', CZ: 'Czechia', RO: 'Romania', SG: 'Singapore', TW: 'Taiwan', SA: 'Saudi Arabia', PK: 'Pakistan', BD: 'Bangladesh', PE: 'Peru', UY: 'Uruguay' }).map(([k, label]) => [k, { label }]));
const RP_DATE = `(SELECT ${rpDateSql('p')} FROM rp_publications p WHERE p.id = t.publication_id)`;   // a year-only date shows as the year (dates.ts)
const FIRST = `coalesce(t.first_public_on, ${RP_DATE})`;
const RP = (col: string) => `(SELECT p.${col} FROM rp_publications p WHERE p.id = t.publication_id)`;
const EVIDENCE: TrackerDef = {
  observatory: 'ai-socioeconomic', key: 'evidence', label: 'Evidence tracker', evidence: true,
  description: 'DRAFT — Empirical studies of AI and employment, productivity, wages, inequality, education, public services and welfare: method, outcomes, countries, sectors and sample, and the finding as the abstract states it (quoted only where its licence allows reuse). Each study is a Research Publications record, read from there.',
  dataset: 'socioeconomic-evidence', table: 'sev_studies',
  scopeText: 'Every AI Socioeconomic Evidence item: curated key studies and Research Publications records that meet the written evidence rules (an empirical method stated in the abstract, a socioeconomic outcome, AI named).',
  // the date shown and used by "What's new" is the FIRST public release (working paper, preprint); the journal date beside it
  view: 'table', title: `o.title`, date: FIRST,
  dateBasis: `CASE WHEN t.first_public_on IS NOT NULL THEN 'first_public_release' ELSE 'publication' END`,
  fields: [
    { key: 'title', label: 'Study', sql: `o.title`, kind: 'text', link: 'url' },
    { key: 'authors', label: 'Authors', sql: RP('authors'), kind: 'list' },
    { key: 'venue', label: 'Venue', sql: RP('venue'), kind: 'text' },
    { key: 'date', label: 'First public', sql: FIRST, kind: 'date', note: 'The first public release (a working paper or preprint) where one is known; otherwise the publication date.' },
    { key: 'first_basis', label: 'How the first-release date is known', sql: `t.first_public_basis`, kind: 'text', link: 'first_url' },
    { key: 'first_url', label: 'First public release', sql: `t.first_public_url`, kind: 'url' },
    { key: 'journal_date', label: 'Published (journal or final version)', sql: RP_DATE, kind: 'date' },
    { key: 'method', label: 'Method', sql: `t.method`, kind: 'enum', codebook: METHODS },
    { key: 'rigour', label: 'Design', sql: `CASE WHEN t.method IN ('rct','quasi_experiment') THEN 'causal' ELSE 'descriptive' END`, kind: 'enum',
      codebook: { causal: { label: 'RCT or quasi-experiment', definition: 'A design that compares those exposed to AI with those not exposed by random assignment or a natural experiment.' }, descriptive: { label: 'Survey, administrative data or modelling' } } },
    { key: 'outcomes', label: 'Outcomes measured', sql: `t.outcomes`, kind: 'enum_list', codebook: OUTCOMES },
    { key: 'countries', label: 'Countries studied', sql: `CASE WHEN cardinality(t.study_countries) = 0 THEN ARRAY['not_stated']::text[] ELSE t.study_countries END`, kind: 'enum_list', codebook: COUNTRY_NAMES, note: 'As the abstract states them; a person adds those the paper names.' },
    { key: 'sectors', label: 'Sectors or settings (as stated)', sql: `t.sectors`, kind: 'list' },
    { key: 'sample', label: 'Sample (as stated)', sql: `t.sample_stated`, kind: 'text' },
    { key: 'finding', label: 'Finding', sql: `t.finding`, kind: 'text', note: 'Quoted from the abstract where its licence allows reuse; otherwise our description of the outcome measured — read the study for its results.' },
    { key: 'basis', label: 'Basis of the finding', sql: `t.finding_basis`, kind: 'enum', codebook: FINDING_BASIS },
    { key: 'type', label: 'Type of publication', sql: RP('publication_type'), kind: 'enum', codebook: ['research-publications', 'publication_type'] },
    { key: 'publication', label: 'Research Publications record', sql: `t.publication_id`, kind: 'text' },
    { key: 'evidence_status', label: 'How the source knows', sql: `'reported_by_third_party'`, kind: 'enum', codebook: ['observatory-developments', 'evidence_status'] },
    { key: 'url', label: 'Study (DOI or landing page)', sql: `coalesce(${RP('landing_url')}, 'https://doi.org/' || ${RP('doi')})`, kind: 'url' },
  ],
  columns: ['title', 'method', 'outcomes', 'countries', 'sample', 'date'],
  filters: [{ field: 'method', kind: 'enum' }, { field: 'outcomes', kind: 'enum_list' }, { field: 'rigour', kind: 'enum' }, { field: 'basis', kind: 'enum' }],
  search: [`o.title`, `t.sample_stated`, `array_to_string(t.sectors, ' ')`, `array_to_string(t.study_countries, ' ')`],
  sorts: { date: { label: 'First public (newest first)', sql: FIRST, dir: 'desc' }, title: { label: 'Title (A–Z)', sql: `lower(o.title)`, dir: 'asc' } },
  defaultSort: 'date',
  notes: ['DRAFT — A finding is the abstract\'s own words only where its licence allows reuse; otherwise we describe what the study measures, never its result. Studies are never scored, combined or ranked.',
    'DRAFT — A preprint or working paper is not peer-reviewed as such.'],
  badges: [{ sql: `${RP('publication_type')} IN ('preprint','working_paper')`, label: 'Preprint or working paper', note: 'Not peer-reviewed as such.' }],
  feed: { kind: 'research_milestone', label: 'Study', quote: 'none' },   // the title is the item: no quote repeated
  inclusion: ['DRAFT — An empirical study of AI\'s effects on employment, productivity, wages, inequality, education, public services or welfare, held as a Research Publications record.',
    'DRAFT — Admitted by the written rules only when its title or abstract names AI, its abstract states an empirical method (RCT, quasi-experiment, administrative data, survey, modelling) and an outcome appears in the title or in a sentence that names AI.',
    'DRAFT — Left out: reviews, commentaries and opinion pieces; studies of attitudes or perceptions (they belong to the public-opinion tracker); records without an abstract; self-deposited records without screening (Zenodo). At most 40 rule-coded candidates a month.',
    'DRAFT — Measured on 1 Dec 2026: of 515 publications screened by the rules (the Research Publications records and a sample of 200 OpenAlex works), 3 were admitted, and all 3 met the criteria on a manual check.'],
  upkeep: { path: 'monthly_collector', sources: ['int-socio-key-studies', 'int-openalex-api'], load: { items: '0–10 candidates a month (rule-coded from the Research Publications collected that month; cap 40)', minutes: 45 },
    onBreak: 'If OpenAlex or the Research Publications collection fails, no study is coded that month; the run and the source health in the admin show it, and the page states the last collection.',
    maintainer: 'An analyst of the observatories (admin: AI & Society Observatory → Approvals; AI Socioeconomic Evidence → Records), who checks the coding against the paper and adds key studies to socioeconomic/curated.ts.' },
};

const SERIES_CB: VocabMap = Object.fromEntries(EUROSTAT_SERIES.map((s) => [s.key, { label: s.label, definition: `Eurostat, dataset ${s.dataset}` }]));
const LATEST_RELEASE = `NOT EXISTS (SELECT 1 FROM sei_series t2 JOIN obs_records o2 ON o2.id = t2.id WHERE t2.series_key = t.series_key AND t2.release_date > t.release_date
  AND (o2.state = 'published' OR (o.state <> 'published' AND o2.state IN ('candidate','in_review'))))`;
const LAST_VALUE = `(SELECT v FROM unnest(t.obs_values) WITH ORDINALITY AS x(v, i) WHERE v <> ':' ORDER BY i DESC LIMIT 1)`;
const LAST_PERIOD = `(SELECT t.periods[i] FROM unnest(t.obs_values) WITH ORDINALITY AS x(v, i) WHERE v <> ':' ORDER BY i DESC LIMIT 1)`;
const INDICATORS: TrackerDef = {
  observatory: 'ai-socioeconomic', key: 'indicators', label: 'Official indicators', evidence: true,
  description: 'DRAFT — Official statistics on AI adoption by enterprises and people, read from Eurostat\'s API and stored as published: values, unit, flags, release date and licence, one series per country.',
  dataset: 'socioeconomic-indicators', table: 'sei_series', scope: LATEST_RELEASE,
  scopeText: 'The latest approved release of each series of AI Socioeconomic Indicators (Eurostat isoc_eb_ai and isoc_ai_iaiu).',
  view: 'table', title: `o.title`, date: `t.release_date`,
  fields: [
    { key: 'geo', label: 'Country or area', sql: `t.geo_label`, kind: 'text', link: 'table_url' },
    { key: 'geo_code', label: 'Code', sql: `t.geo_code`, kind: 'text' },
    { key: 'series', label: 'Indicator', sql: `split_part(t.series_key, ':', 2)`, kind: 'enum', codebook: SERIES_CB },
    { key: 'indicator', label: 'Indicator (as the producer labels it)', sql: `t.indicator_label`, kind: 'text' },
    { key: 'latest', label: 'Latest value (as published)', sql: LAST_VALUE, kind: 'text' },
    { key: 'latest_period', label: 'Latest period', sql: LAST_PERIOD, kind: 'text' },
    { key: 'unit', label: 'Unit', sql: `t.unit`, kind: 'text' },
    { key: 'periods', label: 'Periods', sql: `t.periods`, kind: 'list' },
    { key: 'values', label: 'Values (as published)', sql: `t.obs_values`, kind: 'list', note: '":" = not available, as the producer marks it.' },
    { key: 'flags', label: 'Flags (as published)', sql: `t.obs_flags`, kind: 'list' },
    { key: 'producer', label: 'Producer', sql: `t.producer`, kind: 'text' },
    { key: 'date', label: 'Release', sql: `t.release_date`, kind: 'date' },
    { key: 'licence', label: 'Licence', sql: `t.licence_stated`, kind: 'text' },
    { key: 'table_url', label: 'The producer\'s table', sql: `t.table_url`, kind: 'url' },
    { key: 'source_url', label: 'Read from (API)', sql: `t.source_url`, kind: 'url' },
  ],
  columns: ['geo', 'series', 'latest', 'latest_period', 'unit', 'date'],
  filters: [{ field: 'series', kind: 'enum' }, { field: 'geo', kind: 'values' }],
  search: [`t.geo_label`, `t.indicator_label`],
  sorts: { geo: { label: 'Country (A–Z)', sql: `lower(t.geo_label)`, dir: 'asc' }, date: { label: 'Release (newest first)', sql: `t.release_date`, dir: 'desc' } },
  defaultSort: 'geo',
  notes: ['DRAFT — Values, units, flags and labels are Eurostat\'s own, unchanged; nothing is estimated, filled or combined, and countries are in alphabetical order, never ranked.',
    'DRAFT — Eurostat data, CC BY 4.0. Definitions and breaks in series: the producer\'s metadata through the table link.'],
  inclusion: ['DRAFT — Free official statistics with an open licence, read from the producer\'s own API: Eurostat\'s enterprises using AI (10 or more persons employed) and individuals using generative AI tools, in total and for work.',
    'DRAFT — Every geography Eurostat publishes for these series, except the euro-area aggregates (the EU-27 aggregate is kept). A series with no published value is left out.'],
  upkeep: { path: 'monthly_collector', sources: ['eu-eurostat-isoc-eb-ai'], load: { items: 'none most months; about 107 series once a year when Eurostat publishes a new release (June), approved as a batch', minutes: 30 },
    onBreak: 'If Eurostat\'s API fails or changes, the run records the error and the admin\'s source health shows it; the page keeps the last approved release and states its release date.',
    maintainer: 'An analyst of the observatories (admin: AI & Society Observatory → Approvals; AI Socioeconomic Indicators → Records). New series are added to EUROSTAT_SERIES in socioeconomic/curated.ts.' },
};

const QUESTIONS_CB: VocabMap = Object.fromEntries(SURVEYS.flatMap((s) => s.questions.map((q) => [q.key, { label: `${q.key === 'pew25-heard-ai' ? 'Heard or read a lot about AI' : 'How the increased use of AI in daily life makes people feel'} (${s.organisation}, ${s.published_on.slice(0, 4)})`, definition: q.wording }])));
const COUNTRY_CB: VocabMap = Object.fromEntries(Object.entries(PEW_COUNTRIES).map(([label, iso]) => [iso, { label }]));
const OPINION: TrackerDef = {
  observatory: 'ai-socioeconomic', key: 'opinion', label: 'Public opinion', evidence: true,
  description: 'DRAFT — Results of major public surveys on AI, recorded exactly as published: question wording, answer, country, fieldwork, sample and result, with the source.',
  dataset: 'public-opinion-ai', table: 'spo_findings',
  scopeText: 'Every Public Opinion on AI item: results of the curated survey toplines, read table by table.',
  view: 'table', title: `o.title`, date: `t.published_on`,
  fields: [
    { key: 'country', label: 'Country', sql: `o.country`, kind: 'enum', codebook: COUNTRY_CB, link: 'source_url' },
    { key: 'question', label: 'Question', sql: `t.question_key`, kind: 'enum', codebook: QUESTIONS_CB },
    { key: 'answer', label: 'Answer', sql: `t.answer`, kind: 'enum' },
    { key: 'result', label: 'Result (as published)', sql: `t.result_text`, kind: 'text' },
    { key: 'wording', label: 'Question wording (as published)', sql: `t.question_wording`, kind: 'text' },
    { key: 'survey', label: 'Survey', sql: `t.survey`, kind: 'text' },
    { key: 'organisation', label: 'Organisation', sql: `t.organisation`, kind: 'text' },
    { key: 'field_start', label: 'Fieldwork from', sql: `t.field_start`, kind: 'date' },
    { key: 'field_end', label: 'Fieldwork to', sql: `t.field_end`, kind: 'date' },
    { key: 'sample', label: 'Sample (as stated)', sql: `t.sample_stated`, kind: 'text' },
    { key: 'quote', label: 'The row as published', sql: `t.source_quote`, kind: 'text' },
    { key: 'date', label: 'Published', sql: `t.published_on`, kind: 'date' },
    { key: 'source_url', label: 'Source', sql: `t.source_url`, kind: 'url' },
  ],
  columns: ['country', 'question', 'answer', 'result', 'date'],
  filters: [{ field: 'question', kind: 'enum' }, { field: 'answer', kind: 'values' }, { field: 'country', kind: 'enum' }],
  search: [`t.survey`, `t.question_wording`, `t.answer`, `o.title`],
  sorts: { country: { label: 'Country (A–Z)', sql: `lower(o.title)`, dir: 'asc' }, date: { label: 'Published (newest first)', sql: `t.published_on`, dir: 'desc' } },
  defaultSort: 'country',
  notes: ['DRAFT — Results exactly as the survey organisation published them. Countries are compared only within the same question of the same survey; results of different surveys are never set against each other.'],
  inclusion: ['DRAFT — Major multi-country or national public surveys on AI by recognised survey organisations or official bodies, with a published topline or report that states the question wording, the country and the result.',
    'DRAFT — A result is proposed only when the published table reads cleanly (each country label paired with its row of values); the row is kept as the source\'s words.'],
  upkeep: { path: 'collector_and_manual', sources: ['int-socio-survey-toplines'], load: { items: 'about 75 results when a survey is added (about twice a year); none otherwise', minutes: 30 },
    onBreak: 'A topline that cannot be read, or whose table no longer reads cleanly, is noted in the collection run and the admin\'s source health; nothing is proposed from it.',
    maintainer: 'An analyst of the observatories (admin: AI & Society Observatory → Approvals; Public Opinion on AI → Records), who adds new surveys to socioeconomic/curated.ts.',
    pointInTime: { asOf: SOCIO_AS_OF, reviewAfterDays: 240 } },
};

const SOCIO_CHARTS: ChartSpec[] = [
  { id: 'evidence_matrix', label: 'Evidence by outcome and method', kind: 'matrix', tracker: 'evidence', group: 'outcomes', column: 'method',
    rule: 'DRAFT — One row per outcome measured, one column per method: each cell counts the studies of the tracker (a study can measure several outcomes). A map of where evidence exists and of which kind — not a measure of what it finds, never a score. Empty cells are gaps in the tracker.' },
  { id: 'evidence_by_country', label: 'Where the evidence comes from', kind: 'bars', tracker: 'evidence', group: 'countries', series: 'rigour', top: 12,
    rule: 'DRAFT — Number of studies per country studied, as the abstract states it (a cross-country study counts once as "Cross-country"), split into RCTs or quasi-experiments and other designs. Studies whose abstract names no country are shown as "Not stated" — never inferred — until a person adds the countries from the paper.' },
  { id: 'indicators_lines', label: 'AI adoption, country by country (Eurostat)', kind: 'lines', tracker: 'indicators', group: 'series', series: 'geo', value: 'values', column: 'periods', code: 'geo_code',
    rule: 'DRAFT — The values Eurostat publishes for each country and year, unchanged (percentages; ":" = not available is left as a gap). One panel per indicator; pick a country to follow it. Countries are never ranked.' },
  { id: 'opinion_points', label: 'Public attitudes to AI, by country', kind: 'points', tracker: 'opinion', group: 'question', series: 'answer', value: 'result', column: 'country',
    rule: 'DRAFT — The share of respondents giving each answer, exactly as the survey published it, one row per country in alphabetical order. Compare countries only within one question of one survey.' },
];
const SOCIO_HEADLINES: HeadlineSpec[] = [
  { id: 'studies', label: 'Empirical studies', tracker: 'evidence', kind: 'count', basis: 'DRAFT — Studies of the evidence tracker (each a Research Publications record).' },
  { id: 'causal', label: 'RCTs or quasi-experiments', tracker: 'evidence', kind: 'share', where: `t.method IN ('rct','quasi_experiment')`, basis: 'DRAFT — Studies whose design compares exposed and unexposed groups by random assignment or a natural experiment.' },
  { id: 'indicator_geos', label: 'Countries with official AI-adoption statistics', tracker: 'indicators', kind: 'distinct', field: 'geo', where: `t.geo_code <> 'EU27_2020'`, basis: 'DRAFT — Countries with at least one Eurostat series in the tracker (the EU-27 aggregate not counted).' },
  { id: 'opinion_countries', label: 'Countries with survey results', tracker: 'opinion', kind: 'distinct', field: 'country', basis: 'DRAFT — Countries with at least one published survey result in the tracker.' },
];
const SOCIO_QUESTIONS: KeyQuestion[] = [
  { id: 'socio-rigorous-evidence', question: 'DRAFT — What does rigorous evidence (RCTs or quasi-experiments) say about AI and work, learning and public services — and where is it missing?', charts: ['evidence_matrix', 'evidence_by_country'], headlines: ['studies', 'causal'],
    method: 'DRAFT — Studies are coded by written rules from their abstracts (method, outcomes, countries) and checked against the source before publication; the matrix counts studies by outcome and method, and empty cells show gaps. Findings are the abstracts\' own words where their licence allows; studies are never scored or combined.' },
  { id: 'socio-adoption', question: 'DRAFT — How fast are firms and people adopting AI, country by country?', charts: ['indicators_lines'], headlines: ['indicator_geos'],
    method: 'DRAFT — Eurostat\'s published values for enterprises using AI and individuals using generative AI, read from its API each month and shown unchanged; a new release is approved by a person.' },
  { id: 'socio-attitudes', question: 'DRAFT — How do public attitudes to AI differ across countries?', charts: ['opinion_points'], headlines: ['opinion_countries'],
    method: 'DRAFT — Survey results exactly as published, compared across countries only within one question of one survey.' },
];

export function socioeconomicProduct(related: ObservatoryProduct['related']): ObservatoryProduct {
  return { key: 'ai-socioeconomic', stage: 'active', tagline: 'DRAFT — What the evidence says about AI and work, learning and public services, how fast AI is adopted, and what people think of it.',
    trackers: [EVIDENCE, INDICATORS, OPINION], charts: SOCIO_CHARTS, headlines: SOCIO_HEADLINES, leadChart: 'evidence_matrix', planned: [],
    feedKinds: ['statistic', 'strategy_or_investment', 'research_milestone'], related, questions: SOCIO_QUESTIONS };
}
