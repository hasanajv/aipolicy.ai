// THE TARGET REGISTRY (technical backbone review of 1 Dec 2026, §2.1 and §7 item 7; owner decision of 1 Dec 2026 "structured
// periodic updates for every database and observatory").
//
// One list of every database, tracker, observatory view, matrix and workflow the platform keeps up to date. Every other
// list is DERIVED from it — never typed again:
//   DATABASE_IDS, OBSERVATORIES           modules/automation/targets.ts   (what can be scheduled)
//   RUN_DATASETS, OBS_COLLECT_TYPES, the  jobs/monthly-update.ts          (what a monthly run collects, and the job types
//     observatory step's dataset list                                      each step works, waits for and counts)
//   GATED_DATASETS                        modules/publishing/monthly-gate.ts (what waits for the owner's approval)
//   OBSERVATORY_DEFS                      modules/datasets/index.ts       (order and membership checked against this list)
//   the observatory collector SQL lists   jobs/observatories-collect.ts
//   DATABASES                             admin/src/databases.js          (the admin workspaces)
//   aip_targets                           the database table, seeded and verified at every start-up (seed.ts)
// test/target-registry.test.ts checks every derived list, ds_datasets both ways, and that every collector job type is
// registered and is worked and counted by its step.
//
// NO IMPORTS: the admin build bundles this file as it is (admin/src/databases.js).

export type TargetKind = 'database' | 'observatory_view' | 'tracker' | 'matrix' | 'workflow' | 'publication';
export type Frequency = 'manual' | 'monthly' | 'biweekly' | 'weekly' | 'daily' | 'custom';
/** How a target's items arrive: collector jobs worked by a step of the monthly run, a person's entry, or derived by rules. */
export type Collector =
  | { kind: 'jobs'; step: string; jobTypes: string[] }
  | { kind: 'step'; step: string }                 // a monthly-run step that is not a per-source job (crawls, re-checks, refresh)
  | { kind: 'admin_entry' }
  | { kind: 'derived'; from: string }
  | { kind: 'none' };
/** ONE VOCABULARY for "is this up to date?" (methodology audit D5, 1 Dec 2026). Three different things, three different
 *  words — in code labels, admin texts and public content:
 *    a TARGET  is "stale"             when its expected update run is overdue by more than its days of grace (aip_target_status);
 *    a RECORD  is "possibly outdated" when its last check against its source is older than its database's limit
 *                                     (ObservatoryDef.staleAfterDays; the data-quality check is named "outdated");
 *    a TRACKER compiled on one date is "point-in-time": after its review period it is "due for re-compilation"
 *                                     (TrackerUpkeep.pointInTime.reviewAfterDays) — never "stale" and never "outdated". */
export const FRESHNESS_VOCABULARY = {
  target: { word: 'stale', rule: 'A database, tracker or re-check is stale when its expected update run is overdue by more than its days of grace.' },
  record: { word: 'possibly outdated', rule: 'A record is possibly outdated when its last check against its source is older than the limit of its database.' },
  tracker: { word: 'point-in-time', rule: 'A point-in-time tracker was compiled on a stated date. After its review period it is due for re-compilation.' },
} as const;

/** The admin workspace entry (admin/src/databases.js). */
export interface AdminEntry { key: string; label: string; area: string; records: string; recordsLabel: string; kind: 'registry' | 'native' | 'observatory' | 'governance' | 'lens';
  held: boolean; monthly: boolean; fields: boolean; corrections: boolean; slug?: string }
export interface TargetDef {
  id: string;
  label: string;
  kind: TargetKind;
  /** Has a row in ds_datasets (the public catalogue). Targets without one are internal (the matrix re-check). */
  dsDataset: boolean;
  /** The tables holding the target's items (record contract: aip_record_types). */
  recordTables: string[];
  collector: Collector;
  /** A monthly run can be started for it (RUN_DATASETS) and the schedule lists it (auto_schedules target_type 'database'). */
  run: boolean;
  /** Its run items wait for the owner's approval of the run (GATED_DATASETS) and the publish trigger checks the run stamp. */
  gated: boolean;
  defaultFrequency: Frequency;
  /** The public "Updates" label follows the schedule (false: the label is a reviewed exception, see `labelNote`). */
  labelFollowsSchedule: boolean;
  labelNote?: string;
  /** Days after the expected run (frequency) plus this grace before the target counts as stale. */
  slaDays: number;
  /** Planning figure: the review load one run normally brings (null: not yet measured). An alert above 2×. */
  expectedItemsPerRun: number | null;
  /** Minimum precision of a verification campaign (null: none set yet). */
  minPrecision: number | null;
  /** Fail closed (migration 358): after the first release, a collector item without a run stamp may not be published until
   *  it is adopted into a run. False only where `failClosedNote` explains why (default true). */
  failClosed?: boolean;
  failClosedNote?: string;
  /** Seed value of aip_targets.first_release_open (owner decision of 1 Dec 2026: the first release only). */
  firstReleaseOpen: boolean;
  /** For an observatory view: the record datasets it shows. */
  datasets?: string[];
  admin: AdminEntry | null;
}

const OBS_COLLECT_STEP = 'observatory-datasets-collect';
const obsAdmin = (id: string, key: string, label: string, extra: Partial<AdminEntry> = {}): AdminEntry => ({ key, label, area: 'observatories', records: `#/observatory/${id}`, recordsLabel: 'Records',
  kind: 'observatory', held: true, monthly: true, fields: true, corrections: true, ...extra });
/** A record dataset kept on the shared observatory scaffold (obs_records + its own table). */
const scaffold = (id: string, label: string, table: string, collector: Collector, o: Partial<TargetDef> & { adminKey?: string; adminLabel?: string; adminExtra?: Partial<AdminEntry> } = {}): TargetDef => ({
  id, label, kind: 'tracker', dsDataset: true, recordTables: ['obs_records', table], collector, run: true, gated: true, defaultFrequency: 'monthly', labelFollowsSchedule: true,
  slaDays: 10, expectedItemsPerRun: null, minPrecision: 0.95, firstReleaseOpen: true,
  admin: obsAdmin(id, o.adminKey ?? id, o.adminLabel ?? label, o.adminExtra), ...o,
});
const jobs = (...jobTypes: string[]): Collector => ({ kind: 'jobs', step: OBS_COLLECT_STEP, jobTypes });
const trackerJobs = (step: string, ...jobTypes: string[]): Collector => ({ kind: 'jobs', step, jobTypes });
const lens = (id: string, label: string, slug: string, datasets: string[]): TargetDef => ({
  id, label, kind: 'observatory_view', dsDataset: true, recordTables: [], collector: { kind: 'derived', from: datasets.join(',') }, run: false, gated: false, defaultFrequency: 'monthly',
  labelFollowsSchedule: true, slaDays: 10, expectedItemsPerRun: null, minPrecision: null, firstReleaseOpen: false, datasets,
  admin: { key: slug, slug, label, area: 'observatories', records: `#/intel-observatory/${slug}`, recordsLabel: 'Trackers', kind: 'lens', held: false, monthly: false, fields: false, corrections: false },
});

/** Every target, in the order the admin menu and the schedule list show them. */
export const TARGETS: readonly TargetDef[] = [
  // ------------------------------------------------------------------ databases (the record of how AI is governed)
  { id: 'bias-registry', label: 'aipolicy Bias Registry', kind: 'database', dsDataset: true, recordTables: ['reports'], collector: { kind: 'admin_entry' }, run: false, gated: false,
    defaultFrequency: 'manual', labelFollowsSchedule: false, labelNote: 'Reports arrive continuously from people; nothing is collected.', slaDays: 0, expectedItemsPerRun: null, minPrecision: null, firstReleaseOpen: false,
    admin: { key: 'registry', label: 'Bias Registry reports', area: 'reports', records: '#/reports', recordsLabel: 'Case queue', kind: 'registry', held: false, monthly: false, fields: false, corrections: false } },
  { id: 'incident-map', label: 'AI Incident Map', kind: 'database', dsDataset: true, recordTables: ['im_cases'], collector: { kind: 'step', step: 'incident-map-check' }, run: true, gated: false,
    defaultFrequency: 'monthly', labelFollowsSchedule: true, slaDays: 10, expectedItemsPerRun: null, minPrecision: null, firstReleaseOpen: false,
    admin: { key: 'incidents', label: 'Incident Map', area: 'incidents', records: '#/incident-map/cases', recordsLabel: 'Cases', kind: 'native', held: false, monthly: true, fields: true, corrections: true } },
  scaffold('evaluations', 'AI Evaluation & Audit Database', 'evo_evaluations', trackerJobs('evaluations-collect', 'evaluation_collect_source'), { kind: 'database', firstReleaseOpen: false, adminLabel: 'Evaluations' }),
  scaffold('accountability', 'AI Remedy Database', 'acc_mechanisms', { kind: 'step', step: 'accountability-collect' }, { kind: 'database', firstReleaseOpen: false, adminLabel: 'Accountability & Remedy' }),
  // Where to turn (database 9, The consequences; Monday prompt Phase 2 A, migration 377): routes come from research runs
  // checked by the independent check and published under decision P; nothing is collected automatically and no monthly run
  // gates them (routes not yet decided go to the independent judges under owner decision 17; admin/where-to-turn.ts lists them).
  scaffold('where-to-turn', 'Where to turn', 'wtt_routes', { kind: 'admin_entry' }, { kind: 'database', run: false, gated: false, slaDays: 40, firstReleaseOpen: true,
    failClosed: false, failClosedNote: 'Routes arrive from research runs, not collector jobs; each is published only after the independent check passed (wtt_owner_decision_needs_passed_check); anything not yet decided goes to the independent judges (owner decision 17), not to the owner.',
    adminLabel: 'Where to turn', adminExtra: { monthly: false } }),
  // Commitments Tracker (inside the Frontier AI & Commitments Observatory; Monday prompt Phase 2 B, migration 378): promises
  // come from research runs checked independently and published under decision P; "not kept" is decided by the independent judges (owner decision 17).
  scaffold('commitments-tracker', 'Commitments Tracker', 'ctr_promises', { kind: 'admin_entry' }, { run: false, gated: false, slaDays: 40, firstReleaseOpen: true,
    failClosed: false, failClosedNote: 'Promises arrive from research runs, not collector jobs; each is published only after the independent check passed (ctr_owner_decision_needs_passed_check); anything not yet decided goes to the independent judges (owner decision 17), not to the owner.',
    adminLabel: 'Commitments Tracker', adminExtra: { monthly: false } }),
  // Public AI Procurement Database (database 10, The systems; Monday prompt Phase 2 C, migration 379): contracts come from
  // research runs with the written search rules, checked independently and published under decision P.
  scaffold('public-procurement', 'Public AI Procurement Database', 'ppr_contracts', { kind: 'admin_entry' }, { kind: 'database', run: false, gated: false, slaDays: 40, firstReleaseOpen: true,
    failClosed: false, failClosedNote: 'Contracts arrive from research runs with the written search rules (docs/PROCUREMENT.md), not collector jobs; each is published only after the independent check passed (ppr_owner_decision_needs_passed_check); anything not yet decided goes to the independent judges (owner decision 17), not to the owner.',
    adminLabel: 'Public AI Procurement', adminExtra: { monthly: false } }),
  { id: 'law-and-standards', label: 'AI Law & Standards Database', kind: 'database', dsDataset: true, recordTables: ['intel_records', 'intel_proposals'], collector: { kind: 'step', step: 'law-monitor' }, run: true, gated: true,
    failClosed: false, failClosedNote: 'The Intelligence Hub pipeline (hub-monthly, crawl and document processing) still runs outside the monthly update runs (review G5); every proposal is decided one by one by a person in Verify. Stamped proposals are gated by their run; set to fail closed once hub-monthly is a step of the run.',
    defaultFrequency: 'monthly', labelFollowsSchedule: true, slaDays: 10, expectedItemsPerRun: null, minPrecision: 0.95, firstReleaseOpen: false,
    admin: { key: 'law', label: 'Law & Standards', area: 'hub', records: '#/hub/records', recordsLabel: 'Records', kind: 'native', held: false, monthly: true, fields: true, corrections: true } },
  { id: 'algorithm-register', label: 'Global Algorithm Register', kind: 'database', dsDataset: true, recordTables: ['algo_systems'], collector: { kind: 'step', step: 'register-compare' }, run: true, gated: false,
    defaultFrequency: 'monthly', labelFollowsSchedule: true, slaDays: 10, expectedItemsPerRun: null, minPrecision: null, firstReleaseOpen: false,
    admin: { key: 'register', label: 'Algorithm Register', area: 'hub', records: '#/hub/register', recordsLabel: 'Entries and refresh', kind: 'native', held: false, monthly: true, fields: true, corrections: true } },
  scaffold('enforcement', 'AI Enforcement & Litigation Tracker', 'enf_actions', trackerJobs('enforcement-collect', 'enforcement_collect_source'), { kind: 'database', firstReleaseOpen: false, adminLabel: 'Enforcement & Litigation' }),
  scaffold('impact-assessments', 'AI Impact Assessment Registry', 'ia_assessments', trackerJobs('impact-assessments-collect', 'impact_assessment_collect_source'), { kind: 'database', firstReleaseOpen: false, adminKey: 'impact', adminLabel: 'Impact Assessments' }),
  scaffold('standards-implementation', 'Standards Implementation Tracker', 'std_adoptions', trackerJobs('standards-collect', 'standards_collect_source'), { kind: 'database', firstReleaseOpen: false, adminKey: 'standards', adminLabel: 'Standards Implementation' }),
  { id: 'governance-implementation', label: 'AI Governance Implementation Database', kind: 'database', dsDataset: true, recordTables: ['gov_observations', 'gov_indicators'], collector: { kind: 'step', step: 'governance-derive' }, run: true, gated: true,
    // The public label follows the schedule (monthly) like every other database (methodology audit D1, 1 Dec 2026): the
    // owner's label of 24 Nov 2026 is "Living database · Updated monthly", the catalogue description says "updated monthly"
    // and the derived values are recomputed in every monthly run. The catalogue's update_frequency said "irregular"; it is
    // set to "monthly" by migration 365, so label, description, catalogue and schedule agree. Values coded by a person are
    // still confirmed as they are found — that is why the grace period is 40 days, not 10.
    defaultFrequency: 'monthly', labelFollowsSchedule: true,
    slaDays: 40, expectedItemsPerRun: null, minPrecision: null, firstReleaseOpen: false,
    admin: { key: 'governance', label: 'Governance Implementation', area: 'observatories', records: '#/governance', recordsLabel: 'Indicators and values', kind: 'governance', held: true, monthly: true, fields: true, corrections: true } },
  // The AI Law Provision Matrix (owner decision of 1 Dec 2026): its re-check is a target of the cycle (review §2.1 P2b).
  { id: 'law-provision-matrix', label: 'AI Law Provision Matrix (re-check)', kind: 'matrix', dsDataset: false, recordTables: ['lpm_cells', 'lpm_laws'], collector: { kind: 'step', step: 'provision-matrix-recheck' }, run: true, gated: true,
    defaultFrequency: 'monthly', labelFollowsSchedule: true, slaDays: 10, expectedItemsPerRun: null, minPrecision: 0.95, firstReleaseOpen: true, admin: null },
  // Compute & capability thresholds in law (migration 355): values of the matrix's threshold provision, fed by the governance feed.
  { id: 'law-thresholds', label: 'Thresholds in law (Provision Matrix values)', kind: 'matrix', dsDataset: false, recordTables: ['lpm_threshold_values'], collector: jobs('law_standards_governance_feed'), run: true, gated: true,
    defaultFrequency: 'monthly', labelFollowsSchedule: true, slaDays: 10, expectedItemsPerRun: null, minPrecision: 0.95, firstReleaseOpen: true, admin: null },
  // Changes over time (S2; migration 367; docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §2.6): the text versions of
  // the coded laws and the ledger of every published answer. The matrix keeps "no collector of its own": the watch step
  // reads what Law & Standards and change detection already produce, and compares the exact text that was coded.
  // The first release is per TEXT VERSION (lpm_text_versions.first_release_open, owner decision D1), not per target.
  { id: 'law-text-versions', label: 'AI Law Provision Matrix (text versions and answer history)', kind: 'matrix', dsDataset: false, recordTables: ['lpm_text_versions', 'lpm_cell_versions'],
    collector: { kind: 'step', step: 'provision-matrix-text-watch' }, run: true, gated: true,
    defaultFrequency: 'monthly', labelFollowsSchedule: true, slaDays: 10, expectedItemsPerRun: null, minPrecision: 0.95, firstReleaseOpen: true, admin: null },
  // Duties on the state (S3; migration 369; design §3.5): a part of the Provision Matrix (lead decision D4: no catalogue
  // entry of its own). One job per tracked unit that is not done; every outcome is a candidate for a person.
  // The first release is per LAW (sd_law_scope.first_release_open). expectedItemsPerRun: measured after the first two runs.
  { id: 'state-duties', label: 'Duties on the state (deadlines and delivery)', kind: 'matrix', dsDataset: false, recordTables: ['sd_duties', 'sd_delivery'],
    collector: { kind: 'jobs', step: 'state-duties-check', jobTypes: ['state_duties_check_unit'] }, run: true, gated: true,
    defaultFrequency: 'monthly', labelFollowsSchedule: true, slaDays: 10, expectedItemsPerRun: null, minPrecision: 0.95, firstReleaseOpen: true, admin: null },
  // ------------------------------------------------------------------ the observatories' trackers (watch AI itself and its effects)
  scaffold('ai-models', 'AI Models', 'aim_models', jobs('ai_models_collect_source'), { adminExtra: { corrections: false } }),
  scaffold('research-publications', 'Research Publications', 'rp_publications', jobs('research_publications_collect_source'), { adminExtra: { corrections: false } }),
  scaffold('observatory-developments', 'Field Developments', 'obd_developments', jobs('observatory_developments_collect_source'), { adminLabel: 'Developments', adminExtra: { corrections: false } }),
  scaffold('safety-commitments', 'Safety Commitments', 'osc_commitments', jobs('safety_commitments_collect_source'), { adminExtra: { corrections: false } }),
  scaffold('safety-frameworks', 'Safety Frameworks', 'osf_frameworks', jobs('safety_frameworks_collect_source'), { adminExtra: { corrections: false } }),
  scaffold('strategic-measures', 'Strategic Measures', 'ogm_measures', jobs('strategic_measures_collect_source'), { adminExtra: { corrections: false } }),
  scaffold('ai-risk-register', 'AI Risk Register', 'arr_statements', jobs('ai_risk_collect_source'), { adminExtra: { corrections: false } }),
  scaffold('ai-security-incidents', 'AI Security Incidents & Attacks', 'asi_incidents', jobs('ai_risk_collect_source'), { adminLabel: 'AI Security Incidents', adminExtra: { corrections: false } }),
  scaffold('ai-risk-assessments', 'AI Risk Assessments by Governments', 'ara_assessments', jobs('ai_risk_collect_source'), { adminLabel: 'AI Risk Assessments', adminExtra: { corrections: false } }),
  scaffold('socioeconomic-evidence', 'AI Socioeconomic Evidence', 'sev_studies', jobs('socioeconomic_collect_source'), { adminLabel: 'Socioeconomic Evidence', adminExtra: { corrections: false } }),
  scaffold('socioeconomic-indicators', 'AI Socioeconomic Indicators', 'sei_series', jobs('socioeconomic_collect_source'), { adminLabel: 'Socioeconomic Indicators', adminExtra: { corrections: false } }),
  scaffold('public-opinion-ai', 'Public Opinion on AI', 'spo_findings', jobs('socioeconomic_collect_source'), { adminExtra: { corrections: false } }),
  // ------------------------------------------------------------------ the six observatory views (API slugs kept) over the record datasets;
  // labelled as the Phase 1 grouping shows them (7 Dec 2026; datasets/grouping.ts, admin sections.jsx)
  lens('frontier-ai-observatory', 'Frontier AI & Commitments Observatory', 'frontier-ai', ['ai-models', 'observatory-developments']),
  lens('ai-safety-observatory', 'AI Safety & Risk Observatory: Safety', 'ai-safety', ['research-publications', 'safety-commitments', 'safety-frameworks']),
  // The list of each view is EXACTLY the targets its public trackers read (methodology audit D2, 1 Dec 2026; checked by
  // test/target-registry.test.ts against the tracker registry): the view's stale flag follows these targets and no other.
  //   AI Risk: its three own record types (it has no tracker over AI Models or Research Publications).
  //   AI Geopolitics: views over Law & Standards (export controls, chip policy) and the Provision Matrix threshold values.
  //     'strategic-measures' stays a registered tracker target (the investments tracker is defined but not public until
  //     its rule is met) and is added back here when that tracker is shown.
  //   AI Socioeconomic: its three own record types (an evidence study links a Research Publications record, but the
  //     tracker reads the study's own table).
  lens('ai-risk-observatory', 'AI Safety & Risk Observatory: Risk', 'ai-risk', ['ai-risk-register', 'ai-security-incidents', 'ai-risk-assessments']),
  lens('ai-geopolitics-observatory', 'Geopolitics records (strategies, export controls)', 'ai-geopolitics', ['law-thresholds', 'law-and-standards']),
  lens('ai-socioeconomic-observatory', 'AI & Society Observatory', 'ai-socioeconomic', ['socioeconomic-evidence', 'socioeconomic-indicators', 'public-opinion-ai']),
  lens('ai-research-observatory', 'AI Research Intelligence (tool)', 'ai-research', ['research-publications', 'observatory-developments']),
  // ------------------------------------------------------------------ publications and retired entries of the catalogue
  { id: 'news', label: 'aipolicy News', kind: 'publication', dsDataset: true, recordTables: ['news_stories'], collector: { kind: 'none' }, run: false, gated: false, defaultFrequency: 'daily',
    labelFollowsSchedule: false, labelNote: 'Mode A: the daily news window is set on the News pages.', slaDays: 3, expectedItemsPerRun: null, minPrecision: null, firstReleaseOpen: false, admin: null },
  { id: 'weekly', label: 'aipolicy Monthly', kind: 'publication', dsDataset: true, recordTables: ['newsletter_editions'], collector: { kind: 'none' }, run: false, gated: false, defaultFrequency: 'monthly',
    labelFollowsSchedule: false, labelNote: 'Drafted in the monthly cycle and published by the owner.', slaDays: 40, expectedItemsPerRun: null, minPrecision: null, firstReleaseOpen: false, admin: null },
  { id: 'procurement', label: 'AI Procurement & Vendor Database (retired)', kind: 'database', dsDataset: true, recordTables: [], collector: { kind: 'none' }, run: false, gated: false, defaultFrequency: 'manual',
    labelFollowsSchedule: false, labelNote: 'Retired: removed from the public platform.', slaDays: 0, expectedItemsPerRun: null, minPrecision: null, firstReleaseOpen: false, admin: null },
];

// ------------------------------------------------------------------ derived lists (each replaces a hand-typed copy)
export const targetById = (id: string) => TARGETS.find((t) => t.id === id) ?? null;
/** RUN_DATASETS: the targets a monthly run can be started for. */
export const RUN_TARGET_IDS: readonly string[] = TARGETS.filter((t) => t.run).map((t) => t.id);
/** GATED_DATASETS: their run items wait for the owner's approval. */
export const GATED_TARGET_IDS: readonly string[] = TARGETS.filter((t) => t.gated).map((t) => t.id);
/** DATABASE_IDS of the schedule: every target a run collects. */
export const SCHEDULED_DATABASE_IDS: readonly string[] = RUN_TARGET_IDS;
/** OBSERVATORIES of the schedule: the views with the record datasets they show. */
export const OBSERVATORY_VIEWS: readonly { id: string; label: string; datasets: string[] }[] = TARGETS.filter((t) => t.kind === 'observatory_view').map((t) => ({ id: t.id, label: t.label, datasets: [...t.datasets!] }));
/** The targets a step collects for, and the collector job types it must work, wait for and count. */
export const targetsOfStep = (step: string) => TARGETS.filter((t) => (t.collector.kind === 'jobs' || t.collector.kind === 'step') && t.collector.step === step);
export const jobTypesOfStep = (step: string): string[] => [...new Set(targetsOfStep(step).flatMap((t) => (t.collector.kind === 'jobs' ? t.collector.jobTypes : [])))];
export const OBSERVATORY_COLLECT_STEP = OBS_COLLECT_STEP;
/** Every collector job type of every target. */
export const COLLECTOR_JOB_TYPES: readonly string[] = [...new Set(TARGETS.flatMap((t) => (t.collector.kind === 'jobs' ? t.collector.jobTypes : [])))];
/** The record datasets kept on the shared observatory scaffold (obs_records), in registry order. */
export const SCAFFOLD_DATASETS: readonly string[] = TARGETS.filter((t) => t.recordTables[0] === 'obs_records').map((t) => t.id);
/** The admin workspaces (admin/src/databases.js), in registry order. */
export const ADMIN_WORKSPACES = TARGETS.filter((t) => t.admin).map((t) => ({ id: t.id, ...t.admin! }));
/** The registry as rows of aip_targets (seed.ts). */
export const targetRows = () => TARGETS.map((t) => ({ id: t.id, kind: t.kind, label: t.label, ds_dataset: t.dsDataset, record_tables: t.recordTables, collector: t.collector,
  run: t.run, gated: t.gated, default_frequency: t.defaultFrequency, label_follows_schedule: t.labelFollowsSchedule, sla_days: t.slaDays,
  expected_items_per_run: t.expectedItemsPerRun, min_precision: t.minPrecision, first_release_open: t.firstReleaseOpen, datasets: t.datasets ?? [], fail_closed: t.failClosed !== false }));
