// What can be scheduled (aipolicy 2.0 Phase 4, WP4.1; docs/AUTOMATION.md §2): databases, observatories, sources,
// agents, collector jobs and workflows, with their default frequency ("monthly" = inside the monthly cycle) and the
// planning figures of the cost estimate. SQL only (module rule R4).

export const FREQUENCIES = ['manual', 'monthly', 'biweekly', 'weekly', 'daily', 'custom'] as const;
export type Frequency = (typeof FREQUENCIES)[number];
export const TARGET_TYPES = ['database', 'observatory', 'source', 'agent', 'job', 'workflow'] as const;
export type TargetType = (typeof TARGET_TYPES)[number];

/** Executions a month at a frequency (planning arithmetic, shown to the person deciding). */
export function runsPerMonth(f: Frequency, customDays?: number | null): number {
  switch (f) {
    case 'manual': return 0;
    case 'monthly': return 1;
    case 'biweekly': return 2;
    case 'weekly': return 4;
    case 'daily': return 30;
    case 'custom': return Math.ceil(30 / Math.max(1, Math.min(366, Number(customDays) || 30)));
  }
}
/** Days between two interim runs (null: not run between cycles). */
export function intervalDays(f: Frequency, customDays?: number | null): number | null {
  return f === 'daily' ? 1 : f === 'weekly' ? 7 : f === 'biweekly' ? 14 : f === 'custom' ? Math.max(1, Number(customDays) || 30) : null;
}
export const frequencyLabel = (f: Frequency, customDays?: number | null) =>
  f === 'monthly' ? 'Monthly (inside the monthly cycle)' : f === 'custom' ? `Every ${customDays} day${customDays === 1 ? '' : 's'}` : f[0]!.toUpperCase() + f.slice(1);

/**
 * The collectors that read sources. Since Phase 4 they no longer run on their own timers: they are stages of the
 * monthly cycle (the monthly update run), or run at a more frequent schedule a Super Administrator confirmed.
 */
export const COLLECTOR_JOB_NAMES = ['hub-schedule', 'hub-recheck', 'hub-oecd', 'hub-discovery', 'law-monitor', 'collect-sources', 'source-discovery',
  'enforcement-collect', 'impact-assessments-collect', 'evaluations-collect', 'standards-collect'] as const;
export const COLLECTOR_JOB_LABELS: Record<string, string> = {
  'hub-schedule': 'Intelligence Hub: schedule source crawls', 'hub-recheck': 'Intelligence Hub: re-check official pages', 'hub-oecd': 'Intelligence Hub: OECD.AI / STIP Compass import',
  'hub-discovery': 'Intelligence Hub: discover each country\'s sources', 'law-monitor': 'Law & Standards: watch official sources and legislative listings',
  'collect-sources': 'Source registry: collect due sources', 'source-discovery': 'Source discovery: suggest new sources',
  'enforcement-collect': 'Enforcement & Litigation Tracker: collect', 'impact-assessments-collect': 'AI Impact Assessment Registry: collect',
  'evaluations-collect': 'AI System Evaluation & Audit Database: collect', 'standards-collect': 'Standards Implementation Tracker: collect',
};

/** The databases a cycle collects (the monthly update's RUN_DATASETS, incl. the observatories' two record datasets). */
export const DATABASE_IDS = ['law-and-standards', 'algorithm-register', 'incident-map', 'enforcement', 'impact-assessments', 'evaluations', 'standards-implementation',
  'accountability', 'governance-implementation', 'ai-models', 'research-publications', 'observatory-developments',
  'safety-commitments', 'safety-frameworks', 'strategic-measures', 'ai-risk-register', 'ai-security-incidents', 'ai-risk-assessments', 'socioeconomic-evidence', 'socioeconomic-indicators', 'public-opinion-ai'] as const;   // step 2: the AI Safety and Geopolitics record types (docs/OBSERVATORIES.md §25–§26)

/** The six observatories and the record datasets they own (modules/observatories/definitions.ts `own`). */
export const OBSERVATORIES: { id: string; label: string; datasets: string[] }[] = [
  { id: 'frontier-ai-observatory', label: 'Frontier AI & Model Intelligence Observatory', datasets: ['ai-models', 'observatory-developments'] },
  { id: 'ai-safety-observatory', label: 'AI Safety & Alignment Observatory', datasets: ['research-publications', 'safety-commitments', 'safety-frameworks'] },
  { id: 'ai-risk-observatory', label: 'AI Risk Intelligence Observatory', datasets: ['ai-models', 'research-publications', 'ai-risk-register', 'ai-security-incidents', 'ai-risk-assessments'] },
  { id: 'ai-geopolitics-observatory', label: 'AI Geopolitics & Strategic Intelligence Observatory', datasets: ['research-publications', 'strategic-measures'] },
  { id: 'ai-socioeconomic-observatory', label: 'AI Socioeconomic Impact Observatory', datasets: ['research-publications', 'socioeconomic-evidence', 'socioeconomic-indicators', 'public-opinion-ai'] },
  { id: 'ai-research-observatory', label: 'AI Research Intelligence Observatory', datasets: ['research-publications', 'observatory-developments'] },
];

/** Workflows. Locked ones are decided elsewhere (the owner's rules, the cycle settings, WP4.3). */
export const WORKFLOWS: { id: string; label: string; mode: 'A' | 'B'; frequency: Frequency; locked: string | null }[] = [
  { id: 'daily-news', label: 'Daily AI news (mode A)', mode: 'A', frequency: 'daily', locked: 'Mode A: the daily news window and its budget are set on the News pages (WP4.3).' },
  { id: 'monthly-cycle', label: 'Monthly full update (mode B)', mode: 'B', frequency: 'monthly', locked: 'Set by the monthly cycle settings (day, hour, on/off).' },
  { id: 'newsletter', label: 'aipolicy Monthly draft', mode: 'B', frequency: 'monthly', locked: 'Drafted inside the monthly cycle; the owner reads, edits and publishes it (never sent automatically).' },
  { id: 'analysis-refresh', label: 'Analysis engine refresh (no AI; recomputes only what changed)', mode: 'B', frequency: 'monthly', locked: null },
];

/**
 * Planning figures (US$ of AI per execution of an agent), used until the ledger has recorded real runs, then the larger
 * of the two. They are deliberately within the owner's shares (monthly cycle US$14: 6 + 3 + 2 = 11; newsletter US$1;
 * manual US$3) and are labelled "Projection, not a measurement" everywhere they are shown. Not provider prices.
 */
export const DEFAULT_AGENT_ESTIMATES: Record<string, number> = {
  collection_extraction: 6, verification_classification: 3, intelligence_analysis: 2, monthly_newsletter: 1, knowledge_engine: 0.5,
};
export const DEFAULT_AGENT_ESTIMATE = 1;

/** The AI step of a monthly update run that belongs to each agent (the cycle skips an agent set to "manual"). */
export const AGENT_OF_AI_STEP: Record<string, string> = { 'ai-extraction': 'collection_extraction', 'ai-verification': 'verification_classification', 'ai-classification': 'intelligence_analysis' };
/** The databases an agent's interim run updates (an interim cycle collects them so the agent has fresh input). */
export const AGENT_DATASETS: Record<string, string[]> = { collection_extraction: ['law-and-standards'], verification_classification: ['law-and-standards'] };

export const CONFIRM_PHRASE = 'confirm cost increase';
