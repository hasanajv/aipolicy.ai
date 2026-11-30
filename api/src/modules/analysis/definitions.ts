// aipolicy 2.0, Phase 3, WP3.3 — the Intelligence and Analytical Engine (spec Pillar 4; Part VIII). THE DEFINITIONS.
//
// Everything the engine computes is declared here in words AND as a rule the code applies: the signal rules, the early-
// warning indicators, the benchmark dimensions and their components, the descriptive relationships of the effectiveness
// analysis and the topics of the policy–technology gap. The methodology document for the owner
// (docs/ANALYSIS-METHODOLOGY.md, DRAFT) is generated from these objects (methodology.ts), so the text and the code cannot
// drift apart. A change of a rule raises its version and the output's query version.
//
// Rules of the engine (Part VIII): published records only; no AI; every number traceable to the records behind it; an
// indicator is never a prediction; a relationship is never a causal claim; no country ranking is published until the owner
// approves the benchmark methodology (switch 'benchmark_ranking', OFF). All labels are DRAFT wording.

export const ENGINE_VERSION = 1;

export const OUTPUTS = ['signals', 'early_warning', 'benchmark', 'effectiveness', 'policy_tech_gap', 'comparison', 'timelines', 'trends'] as const;
export type OutputId = (typeof OUTPUTS)[number];

/** Query version per output: '<output>@<n>'. Raise n with every change of the output's rules or queries. */
export const QUERY_VERSIONS: Record<OutputId, string> = {
  signals: 'signals@1', early_warning: 'early_warning@1', benchmark: 'benchmark@1', effectiveness: 'effectiveness@1',
  policy_tech_gap: 'policy_tech_gap@1', comparison: 'comparison@1', timelines: 'timelines@1', trends: 'trends@1',
};

/** Outputs whose result depends on the reference month (a moving window), so the month is part of their input hash. */
export const TIME_RELATIVE: OutputId[] = ['signals', 'early_warning', 'trends'];

export const OUTPUT_LABELS: Record<OutputId, string> = {
  signals: 'AIPolicy Signals', early_warning: 'Early-warning indicators', benchmark: 'Global AI Governance Benchmark (dimension values)',
  effectiveness: 'Governance effectiveness: descriptive relationships', policy_tech_gap: 'Policy–technology gap', comparison: 'Country comparison data',
  timelines: 'Regulatory and enforcement timelines', trends: 'Trend series',
};

// ------------------------------------------------------------------ configuration (settings 'analysis.config')
export interface AnalysisConfig {
  /** Signals: a sanction counts as a major enforcement decision at or above this amount in its own currency. */
  enforcement_thresholds: Record<string, number>;
  /** Signals: a signal is "recent" when its event date falls in the last N complete months before the reference month. */
  signal_recent_months: number;
  /** Early warning: the window (complete months) compared with the window before it. */
  ew_window_months: number;
  /** Early warning: an indicator needs at least this many month-dated records in the current window to be assessed. */
  ew_min_count: number;
  /** Early warning: an indicator is above its threshold when the current window exceeds the previous one by this share (0.5 = +50 %). */
  ew_change_threshold: number;
  /** Benchmark: a dimension value is given only when at least this share of its components has a value for the jurisdiction. */
  benchmark_min_coverage: number;
  /** Benchmark ranking (only when switched on and approved): a jurisdiction needs values in at least this many dimensions. */
  benchmark_min_dimensions: number;
  /** Gap: a jurisdiction–topic pair is listed when at least this many technology records exist. */
  gap_min_technology_records: number;
}

export const DEFAULT_CONFIG: AnalysisConfig = {
  // One threshold per currency, in that currency (no conversion: an exchange rate would be an input we do not hold).
  enforcement_thresholds: { EUR: 1_000_000, USD: 1_000_000, GBP: 1_000_000, CHF: 1_000_000, CAD: 1_500_000, AUD: 1_500_000, SEK: 10_000_000, NOK: 10_000_000, DKK: 7_500_000, PLN: 4_000_000, HUF: 400_000_000, JPY: 150_000_000, KRW: 1_300_000_000, INR: 80_000_000, BRL: 5_000_000, CNY: 7_000_000 },
  signal_recent_months: 12,
  ew_window_months: 12,
  ew_min_count: 5,
  ew_change_threshold: 0.5,
  benchmark_min_coverage: 0.5,
  benchmark_min_dimensions: 6,
  gap_min_technology_records: 3,
};

/** Admin-editable limits of each setting (the admin route refuses anything outside). */
export const CONFIG_LIMITS: Record<Exclude<keyof AnalysisConfig, 'enforcement_thresholds'>, [number, number]> = {
  signal_recent_months: [1, 60], ew_window_months: [3, 36], ew_min_count: [1, 1000], ew_change_threshold: [0.05, 10],
  benchmark_min_coverage: [0.2, 1], benchmark_min_dimensions: [1, 9], gap_min_technology_records: [1, 1000],
};

export const SWITCHES = { benchmark_ranking: false } as const;
export type SwitchId = keyof typeof SWITCHES;

// ------------------------------------------------------------------ shared rule fragments
/** Statuses of a Law & Standards record that mean the instrument applies. */
export const IN_FORCE_STATUSES = ['in_force', 'partially_applicable'];
/** Statuses that mean the instrument was adopted (it may or may not apply yet). */
export const ADOPTED_STATUSES = ['adopted', 'in_force', 'partially_applicable'];
/** A binding AI instrument: a legal record or a treaty that the record marks binding. */
export const BINDING_RULE = 'Law & Standards record of kind "legal" (or an agreement of type "treaty") marked binding = yes';

/** The 27 member states of the European Union: an EU instrument applies in them (used where a rule says "via the EU"). */
export const EU_MEMBERS = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE'];

/** Incident Map legal statuses that record an outcome by a court or a regulator (including ones under appeal or annulled). */
export const COURT_REGULATOR_OUTCOMES = ['final_court_ruling', 'regulator_decision', 'court_ruling_under_appeal', 'regulator_decision_under_appeal', 'claim_rejected_or_no_violation_found', 'decision_annulled'];
/** Enforcement procedural statuses that record a decision or a settlement. */
export const DECIDED_ENFORCEMENT = ['final_decision', 'settled', 'under_appeal', 'overturned'];

// ------------------------------------------------------------------ 1. AIPolicy Signals
export interface SignalRule { id: string; version: number; area: string; label: string; rule: string; date: string; source: string }
export const SIGNAL_RULES: SignalRule[] = [
  { id: 'SIG-LAW-ADOPTED', version: 1, area: 'regulation', label: 'New binding AI instrument adopted', source: 'Law & Standards (published records)',
    rule: `${BINDING_RULE}, status adopted, in force or partially applicable, with a recorded adoption date.`, date: 'the recorded adoption date' },
  { id: 'SIG-LAW-IN-FORCE', version: 1, area: 'regulation', label: 'Binding AI instrument entered into force', source: 'Law & Standards (published records)',
    rule: `${BINDING_RULE}, status in force or partially applicable, with a recorded date of entry into force (or of application) on or before the reference date.`, date: 'the recorded date of entry into force or application' },
  { id: 'SIG-ENF-MAJOR', version: 1, area: 'enforcement', label: 'Major enforcement decision', source: 'Enforcement & Litigation (published records)',
    rule: 'Enforcement record with a decision or settlement (final decision, settled, under appeal, overturned) and a sanction amount at or above the configured threshold of its own currency (no currency conversion; a currency without a threshold is listed as not assessed).', date: 'the recorded decision date (else the record date)' },
  { id: 'SIG-INC-OUTCOME', version: 1, area: 'incidents', label: 'Incident with a court or regulator outcome', source: 'AI Incident Map (published cases)',
    rule: 'Incident Map case whose legal status records an outcome by a court or a regulator: final court ruling, regulator decision, court ruling or regulator decision under appeal, claim rejected / no violation found, decision annulled.', date: 'the case\'s key date (ruling, decision or report)' },
  { id: 'SIG-MODEL-NEW', version: 1, area: 'technology', label: 'New AI model recorded', source: 'AI Models (Frontier AI observatory; counted only once the dataset is published)',
    rule: 'AI model record published, with a recorded announcement date. While the AI Models dataset is not public this rule finds nothing.', date: 'the recorded announcement date' },
  { id: 'SIG-EVAL-NEW', version: 1, area: 'safety', label: 'New safety or system evaluation published', source: 'Evaluations (published records)',
    rule: 'Evaluation record published, with a recorded publication date of the evaluation report.', date: 'the recorded publication date (else the record date)' },
];

// ------------------------------------------------------------------ 2. Early warning
export const EW_AREAS = ['safety', 'governance', 'technology', 'geopolitics', 'socioeconomic', 'regulation', 'incidents'] as const;
export interface IndicatorDef { id: string; version: number; area: (typeof EW_AREAS)[number]; label: string; source: string; rule: string; date: string }
export const EW_INDICATORS: IndicatorDef[] = [
  { id: 'EW-SAF-EVAL', version: 1, area: 'safety', label: 'Evaluations of AI systems published', source: 'Evaluations', rule: 'Published evaluation records.', date: 'publication date of the report' },
  { id: 'EW-SAF-MODEL-RISK', version: 1, area: 'safety', label: 'AI models with a risk stated by a source', source: 'AI Models (once published)', rule: 'Published AI model records with at least one stated risk.', date: 'announcement date' },
  { id: 'EW-GOV-STRAT', version: 1, area: 'governance', label: 'National AI strategies and action plans adopted', source: 'Law & Standards', rule: 'Published policy records of type national AI strategy or action plan, status adopted.', date: 'adoption date' },
  { id: 'EW-GOV-INST', version: 1, area: 'governance', label: 'Institutions with AI responsibilities established', source: 'Law & Standards (institutions)', rule: 'Published institutions with a recorded establishment date.', date: 'establishment date' },
  { id: 'EW-TEC-GENAI', version: 1, area: 'technology', label: 'Public-sector uses of generative AI started', source: 'Algorithm Register + knowledge graph', rule: 'Published register entries with a USES_TECHNOLOGY edge to "Generative AI" (stated by the register itself).', date: 'start date the register states' },
  { id: 'EW-TEC-MODEL', version: 1, area: 'technology', label: 'AI models announced', source: 'AI Models (once published)', rule: 'Published AI model records.', date: 'announcement date' },
  { id: 'EW-GEO-AGREE', version: 1, area: 'geopolitics', label: 'International agreements on AI adopted', source: 'Law & Standards', rule: 'Published agreement records (treaties, declarations, partnerships, recommendations) with status adopted or in force.', date: 'adoption date' },
  { id: 'EW-GEO-COMPUTE', version: 1, area: 'geopolitics', label: 'Export-control, semiconductor and compute instruments', source: 'Law & Standards', rule: 'Published records whose title or summary matches the keyword rule "export control | semiconductor | chip | compute | supercomput | data cent(re|er)".', date: 'adoption date (else publication date)' },
  { id: 'EW-SOC-INC', version: 1, area: 'socioeconomic', label: 'Incidents in social sectors', source: 'AI Incident Map', rule: 'Published cases in the sectors social benefits, employment, education, health, housing and planning, public services, tax and revenue.', date: 'key date of the case' },
  { id: 'EW-SOC-REG', version: 1, area: 'socioeconomic', label: 'Public-sector algorithmic systems started (official registers)', source: 'Algorithm Register', rule: 'Published entries of kind official register.', date: 'start date the register states' },
  { id: 'EW-REG-BIND', version: 1, area: 'regulation', label: 'Binding AI instruments adopted', source: 'Law & Standards', rule: `${BINDING_RULE}, status adopted, in force or partially applicable.`, date: 'adoption date' },
  { id: 'EW-REG-BILL', version: 1, area: 'regulation', label: 'AI bills introduced', source: 'Law & Standards', rule: 'Published legal records of type bill.', date: 'introduction date (else announcement date)' },
  { id: 'EW-INC-CASE', version: 1, area: 'incidents', label: 'Incidents documented', source: 'AI Incident Map', rule: 'Published cases.', date: 'key date of the case' },
  { id: 'EW-INC-ENF', version: 1, area: 'incidents', label: 'Enforcement decisions and settlements', source: 'Enforcement & Litigation', rule: 'Published enforcement records with a decision or settlement.', date: 'decision date' },
];
export const EW_STATUS = {
  above_threshold: 'Indicator above its threshold (a change in the records held; not a prediction)',
  within_threshold: 'Indicator within its threshold',
  insufficient_data: 'Not assessed: too few month-dated records',
} as const;

// ------------------------------------------------------------------ 3. Global AI Governance Benchmark
export const BENCHMARK_DIMENSIONS = [
  { id: 'regulatory_development', label: 'Regulatory development', definition: 'Whether the jurisdiction has adopted AI-specific binding rules, has draft rules under consideration, and has a national AI strategy.' },
  { id: 'institutional_capacity', label: 'Institutional capacity', definition: 'Whether bodies with AI responsibilities exist and are resourced: a competent authority, coordination, stated staff and budget, a public AI safety or testing institute, public research funding.' },
  { id: 'implementation', label: 'Implementation', definition: 'Evidence that rules and standards are applied in practice: standards referenced and applied, published statements on AI use, recorded standards adoption.' },
  { id: 'enforcement', label: 'Enforcement', definition: 'Powers to obtain information and to sanction, and recorded decisions and sanctions concerning AI systems.' },
  { id: 'transparency', label: 'Transparency', definition: 'Disclosure duties and practice for public-sector AI: registers, disclosure duties, published procurement information.' },
  { id: 'accountability', label: 'Accountability', definition: 'Rights and routes to contest automated decisions, independent oversight bodies, participation of civil society.' },
  { id: 'risk_assessment', label: 'Risk assessment', definition: 'Required and published impact assessments, oversight, logging duties and prohibited practices.' },
  { id: 'public_sector_governance', label: 'Public-sector AI governance', definition: 'Rules for automated decision-making by public bodies, AI-specific procurement rules and a central unit for public-sector AI.' },
  { id: 'international_cooperation', label: 'International cooperation', definition: 'Participation in international AI standardisation and agreements.' },
] as const;
export type DimensionId = (typeof BENCHMARK_DIMENSIONS)[number]['id'];

export interface BenchmarkComponent {
  id: string; dimension: DimensionId; label: string;
  /** 'indicator': a Governance Implementation indicator (published observations); 'record': a fact read from published records. */
  kind: 'indicator' | 'record';
  source: string; coding: string;
}
const ind = (id: string, dimension: DimensionId, label: string): BenchmarkComponent => ({ id, dimension, label, kind: 'indicator', source: `Governance Implementation indicator ${id} (published observations)`,
  coding: 'Categorical: yes / participating = 1, observing = 0.5, no / not a member = 0. Count or amount: a stated value above 0 = 1, 0 = 0. "No evidence found" and "not collected" = no value (never coded 0); "not applicable" = left out of the component count.' });
const rec = (id: string, dimension: DimensionId, label: string, source: string, coding: string): BenchmarkComponent => ({ id, dimension, label, kind: 'record', source,
  coding: `${coding} = 1. No such record = no value: absence of a record is not evidence of absence, so a record fact is never coded 0.` });

export const BENCHMARK_COMPONENTS: BenchmarkComponent[] = [
  ind('GOV-LEG-01', 'regulatory_development', 'AI-specific binding law in force'),
  ind('GOV-LEG-02', 'regulatory_development', 'AI-specific bill or draft law under consideration'),
  ind('GOV-LEG-03', 'regulatory_development', 'National AI strategy adopted'),
  rec('LS-BINDING-IN-FORCE', 'regulatory_development', 'Binding AI instrument in force recorded in Law & Standards', 'Law & Standards (published records)', `At least one published ${BINDING_RULE} with status in force or partially applicable, for the jurisdiction (an EU instrument counts for EU member states)`),
  rec('LS-STRATEGY', 'regulatory_development', 'National AI strategy recorded in Law & Standards', 'Law & Standards (published records)', 'At least one published policy record of type national AI strategy with status adopted'),
  ind('GOV-INS-01', 'institutional_capacity', 'Competent authority for AI designated in law'),
  ind('GOV-INS-03', 'institutional_capacity', 'Coordination mechanism between authorities on AI'),
  ind('GOV-RCP-01', 'institutional_capacity', 'Staff working on AI supervision (as stated)'),
  ind('GOV-RCP-02', 'institutional_capacity', 'Budget for AI supervision (as stated)'),
  ind('GOV-RES-01', 'institutional_capacity', 'Public research funding programme dedicated to AI'),
  ind('GOV-RES-02', 'institutional_capacity', 'Public institute for AI safety, testing or evaluation'),
  rec('LS-INSTITUTION', 'institutional_capacity', 'Institution with AI responsibilities recorded in Law & Standards', 'Law & Standards (published institutions)', 'At least one published institution of the jurisdiction'),
  ind('GOV-STD-01', 'implementation', 'Technical standard for AI referenced in law or an official act'),
  ind('GOV-STD-03', 'implementation', 'Public body states it applies a standard to an AI system'),
  ind('GOV-PST-02', 'implementation', 'Public bodies publish statements on their AI use'),
  rec('SI-ADOPTION', 'implementation', 'Standards adoption recorded', 'Standards Implementation (published records)', 'At least one published record of the jurisdiction'),
  ind('GOV-RCP-03', 'enforcement', 'Power to obtain information from providers or deployers of AI'),
  ind('GOV-ENF-01', 'enforcement', 'Power to sanction breaches of AI rules'),
  ind('GOV-ENF-02', 'enforcement', 'Final decision by a regulator or court concerning an AI system published'),
  ind('GOV-ENF-03', 'enforcement', 'Sanctions imposed under AI-specific law (as stated)'),
  rec('EN-DECISION', 'enforcement', 'Enforcement decision recorded', 'Enforcement & Litigation (published records)', 'At least one published record of the jurisdiction with a decision or settlement'),
  rec('IM-OUTCOME', 'enforcement', 'Incident with a court or regulator outcome recorded', 'AI Incident Map (published cases)', 'At least one published case of the jurisdiction whose legal status records a court or regulator outcome'),
  ind('GOV-PST-01', 'transparency', 'Duty for public bodies to disclose their use of AI'),
  ind('GOV-REG-01', 'transparency', 'Official public register of AI systems (national or Union level)'),
  ind('GOV-REG-02', 'transparency', 'Official public register of AI systems (sub-national level)'),
  ind('GOV-REG-04', 'transparency', 'Legal obligation to record systems in a public register'),
  ind('GOV-PRC-02', 'transparency', 'Award of an AI-related public contract published'),
  ind('GOV-PRC-03', 'transparency', 'Contract text for an AI system published'),
  rec('AR-OFFICIAL', 'transparency', 'Entries from an official register held by the Algorithm Register', 'Algorithm Register (published entries of kind official register)', 'At least one published official-register entry of the jurisdiction'),
  ind('GOV-CMP-01', 'accountability', 'Right to explanation, human review or to contest an automated decision'),
  ind('GOV-CMP-02', 'accountability', 'Complaint route documented by an official body'),
  ind('GOV-CMP-03', 'accountability', 'Complaints about AI reported by a competent body'),
  ind('GOV-IND-01', 'accountability', 'Independent body with a mandate over public-sector AI use'),
  ind('GOV-IND-02', 'accountability', 'Audit or review of public-sector AI published by an independent body'),
  ind('GOV-IND-03', 'accountability', 'Data protection authority with powers over automated decisions'),
  ind('GOV-PAR-01', 'accountability', 'Public consultation held on an AI law or strategy'),
  ind('GOV-PAR-02', 'accountability', 'Standing advisory body on AI that includes civil society'),
  rec('AC-MECHANISM', 'accountability', 'Accountability or remedy mechanism recorded', 'Accountability & Remedy (published records)', 'At least one published record of the jurisdiction'),
  ind('GOV-IAS-01', 'risk_assessment', 'Required impact assessment of AI systems used by public bodies'),
  ind('GOV-IAS-02', 'risk_assessment', 'Requirement to publish the impact assessment or its summary'),
  ind('GOV-IAS-03', 'risk_assessment', 'Completed impact assessment published'),
  ind('GOV-OVR-01', 'risk_assessment', 'Human oversight required for high-risk AI or automated decisions'),
  ind('GOV-OVR-02', 'risk_assessment', 'Record-keeping or logging requirements for AI systems'),
  ind('GOV-OVR-03', 'risk_assessment', 'Prohibited AI practices defined in law'),
  rec('IA-PUBLISHED', 'risk_assessment', 'Impact assessment recorded', 'Impact Assessments (published records)', 'At least one published record of the jurisdiction'),
  ind('GOV-LEG-04', 'public_sector_governance', 'Rules on automated decision-making by public bodies in law'),
  ind('GOV-PRC-01', 'public_sector_governance', 'AI-specific procurement rules for public buyers'),
  ind('GOV-INS-02', 'public_sector_governance', 'Central government unit responsible for public-sector AI'),
  ind('GOV-STD-02', 'international_cooperation', 'National standards body participates in international AI standardisation'),
];
export const BENCHMARK_RULES = {
  value: 'Dimension value = the mean of the component values that have a value (0 to 1), given only when the share of the dimension\'s components with a value (coverage) is at least the configured minimum. Not a score of the quality of governance: a share of recorded elements.',
  coverage: 'Coverage = components with a value ÷ components of the dimension (components coded "not applicable" are left out of both).',
  population: 'Jurisdictions: the countries and the EU of the countries table (jurisdictions in scope).',
  ranking: 'No overall ranking is published. The code can order jurisdictions by the mean of their dimension values (only jurisdictions with values in at least the configured number of dimensions, ties share a rank) behind the switch "benchmark_ranking", which is OFF and can only be switched on by a Super Administrator while the benchmark methodology of the current definitions is approved.',
  weights: 'All components of a dimension count equally; all dimensions count equally in the (unpublished) ranking. No weights are estimated.',
};

// ------------------------------------------------------------------ 4. Governance effectiveness (descriptive only)
export interface RelationDef { id: string; version: number; label: string; exposure: string; outcome: string; population: string; caveats: string[] }
export const EFFECTIVENESS_RELATIONS: RelationDef[] = [
  { id: 'REL-LAW-ENF', version: 1, label: 'Binding AI law in force and recorded enforcement',
    exposure: `Binding AI instrument in force: a published ${BINDING_RULE} in force or partially applicable for the jurisdiction (an EU instrument counts for EU member states), or Governance Implementation GOV-LEG-01 = yes.`,
    outcome: 'At least one published Enforcement & Litigation record with a decision or settlement, or an Incident Map case with a court or regulator outcome, for the jurisdiction.',
    population: 'Jurisdictions in scope with at least one published Law & Standards record (so that the law side can be read).',
    caveats: ['Most recorded enforcement applies general law (data protection, consumer, anti-discrimination), not AI-specific law.', 'A recorded decision reflects what the databases have collected so far, not every decision taken.'] },
  { id: 'REL-INST-ENF', version: 1, label: 'Recorded AI institution and recorded enforcement',
    exposure: 'At least one published Law & Standards institution of the jurisdiction, or Governance Implementation GOV-INS-01 = yes.',
    outcome: 'As REL-LAW-ENF.', population: 'As REL-LAW-ENF.',
    caveats: ['Institution records are partly AI-researched and not individually reviewed (evidence class shown in the Knowledge Engine).'] },
  { id: 'REL-LAW-IA', version: 1, label: 'Binding AI law in force and published impact assessments',
    exposure: 'As REL-LAW-ENF.', outcome: 'At least one published Impact Assessments record for the jurisdiction.', population: 'As REL-LAW-ENF.',
    caveats: ['Impact assessments are collected from public registers and publications; jurisdictions without such a register are under-represented.'] },
];
export const CORRELATION_NOTE = 'Correlation, not causation: these tables describe how often two recorded facts occur together. They do not show that one causes the other; differences in data collection between jurisdictions alone can produce them. No statistical test is applied; the numbers are small.';

// ------------------------------------------------------------------ 5. Policy–technology gap
export interface GapTopic { id: string; version: number; label: string; register_technologies: string[]; incident_system_types: string[]; models: boolean; regulation_keywords: string }
export const GAP_TOPICS: GapTopic[] = [
  { id: 'generative_ai', version: 1, label: 'Generative AI and general-purpose models', register_technologies: ['Generative AI'], incident_system_types: ['generative_ai'], models: true,
    regulation_keywords: 'generative|foundation model|general[- ]purpose ai|general[- ]purpose model|large language model|\\bllm|chatbot|deepfake|synthetic (media|content)' },
  { id: 'biometrics_vision', version: 1, label: 'Biometrics and computer vision', register_technologies: ['Computer vision'], incident_system_types: ['facial_or_biometric_recognition'], models: false,
    regulation_keywords: 'biometric|facial recognition|face recognition|remote identification|computer vision|surveillance' },
  { id: 'automated_decisions', version: 1, label: 'Automated decision-making and scoring', register_technologies: ['Rule-based', 'Mixed (rules and learning)', 'Robotic process automation', 'Statistical model'],
    incident_system_types: ['eligibility_or_entitlement_decision', 'risk_scoring_or_fraud_detection', 'credit_or_insurance_scoring', 'automated_debt_or_enforcement', 'predictive_policing_or_justice_risk'], models: false,
    regulation_keywords: 'automated decision|automated individual decision|algorithmic|profiling|scoring|public sector' },
  { id: 'language_processing', version: 1, label: 'Natural language processing', register_technologies: ['Natural language processing'], incident_system_types: ['content_recommendation_or_moderation'], models: false,
    regulation_keywords: 'natural language|language model|content moderation|recommender|recommendation system' },
  { id: 'employment_ai', version: 1, label: 'AI in employment and worker management', register_technologies: [], incident_system_types: ['hiring_or_worker_management'], models: false,
    regulation_keywords: 'employment|worker|workplace|hiring|recruit|labou?r' },
  { id: 'autonomous_systems', version: 1, label: 'Autonomous vehicles and robots', register_technologies: [], incident_system_types: ['autonomous_vehicle_or_robot'], models: false,
    regulation_keywords: 'autonomous|self-driving|automated driving|driverless|robot|drone|unmanned' },
];
export const GAP_STATUS = {
  no_instrument_recorded: 'No instrument recorded: no Law & Standards record on the topic and no binding AI instrument in force recorded for the jurisdiction',
  non_binding_only: 'Only non-binding instruments on the topic recorded, and no binding AI instrument in force',
  general_binding_only: 'A binding AI instrument in force is recorded, none specific to the topic',
  topic_binding_recorded: 'A binding instrument on the topic in force is recorded',
} as const;
export type GapStatus = keyof typeof GAP_STATUS;
export const GAP_NOTE = 'A gap here is a gap in what the databases record: technology records (register entries, incidents, models) without a recorded instrument on the same topic. It is not a finding that a jurisdiction has no rules; Law & Standards coverage is still growing. Topic matching uses written keyword rules on titles and summaries.';

// ------------------------------------------------------------------ public notes
export const ENGINE_NOTES = [
  'DRAFT wording; methodology awaiting the owner\'s approval.',
  'Computed from published records only, by written rules; no AI.',
  'Every number comes with the record ids or the counts behind it, the query version and the content hash of its inputs.',
  'Counts of records held by aipolicy, not measures of how often something happens: a change can be a change in coverage.',
  'Indicators are not predictions; relationships are not causal claims; no ranking is published.',
];
