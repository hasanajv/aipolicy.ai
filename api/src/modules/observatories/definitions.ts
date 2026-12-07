// aipolicy 2.0, Phase 3, WP3.1 — the six intelligence observatories (spec Pillar 2, 2.1–2.6; docs/OBSERVATORIES.md).
//
// An observatory is a VIEW over the shared Knowledge Engine, not a database (spec Phase 3: "each observatory uses the shared
// Knowledge Engine and does not create disconnected databases"; audit finding R10, §8). Each definition says:
//   scope       what it monitors (the spec's list) and its inclusion rules, in words (DRAFT wording);
//   topics      its topic taxonomy (taxonomy.ts);
//   draws       which records of which databases it includes, by WRITTEN rules over their own fields (draws.ts holds the
//               SQL; each draw's `rule` says the same in words) — never by AI, never by a score;
//   outputs     the Pillar 2 outputs as deterministic queries (outputs.ts); outputs that need prose are monthly AI tasks
//               (mode B) registered SWITCHED OFF (migration 292) and never run here.
// The `id` is the observatory's ds_datasets row (migration 290: kind intelligence_observatory, status in_development,
// not listed) which holds its public texts; the `slug` is its address (/v1/observatories/<slug>).
// Phase 1 (7 Dec 2026): the six are shown as FOUR observatories (modules/datasets/grouping.ts); slugs and ids stay. The
// three that map one to one carry the new approved names (as ds_datasets after migration 375); ai-safety and ai-risk are
// the two parts of the AI Safety & Risk Observatory and keep their own names; ai-research is a tool of Research & Analysis.
import type { ObservatoryKey } from './taxonomy.js';

export interface DrawDef { id: string; dataset: string; label: string; rule: string }
export interface OutputDef { id: string; label: string; kind: 'table' | 'timeline' | 'profiles' | 'counts' | 'comparison' | 'summary'; description: string; params?: string[] }
export interface IntelObservatory {
  slug: ObservatoryKey; id: string; position: number; name: string; short: string;
  monitors: string[]; inclusion: string[]; draws: DrawDef[]; outputs: OutputDef[];
  /** The monthly AI task (mode B, disabled) for the outputs that need prose. */
  aiTask: string; aiOutputs: string[];
  /** The record datasets whose new records this observatory adds (its "own new records"). */
  own: ('ai-models' | 'research-publications')[];
  wording: 'draft';
}

const COMMON_OUTPUTS: OutputDef[] = [
  { id: 'topics', label: 'Topic classification', kind: 'counts', description: 'DRAFT — Published records per topic of the observatory (a record can have several topics). Counts of records held, not measures of importance.' },
  { id: 'timeline', label: 'Development timeline', kind: 'timeline', description: 'DRAFT — Published records in date order (newest first) with counts per month.', params: ['topic', 'dataset', 'country', 'year_from', 'year_to', 'page', 'pageSize'] },
  { id: 'trends', label: 'Trends', kind: 'counts', description: 'DRAFT — Published records per topic and month over the last 24 months. A count of records held; not a forecast.' },
  { id: 'countries', label: 'Cross-country comparison', kind: 'comparison', description: 'DRAFT — Published records per country and topic, in country order (never a ranking). `countries` compares up to six countries side by side.', params: ['countries', 'topic'] },
];
const summary = (id: string, label: string): OutputDef => ({ id, label, kind: 'summary', description: 'DRAFT — A monthly summary written with AI from the published records of the month, with citations, reviewed by a person. Registered switched off: not produced while AI is off.' });

export const INTEL_OBSERVATORIES: IntelObservatory[] = [
  {
    slug: 'frontier-ai', id: 'frontier-ai-observatory', position: 1, name: 'Frontier AI & Commitments Observatory', short: 'Frontier AI & Commitments', wording: 'draft',
    monitors: ['Frontier AI models', 'Model releases', 'Model developers', 'Technical capabilities', 'Performance benchmarks', 'Open-source developments', 'Multimodal systems', 'AI infrastructure', 'Compute developments', 'Significant technical advances'],
    inclusion: [
      'DRAFT — Every AI model record (AI Models): models announced by their developers through the registered sources, with what those sources state.',
      'DRAFT — Research publications classified under a frontier topic (benchmarks, capabilities, open-weight models, multimodal systems, infrastructure, compute, technical advances).',
      'DRAFT — Published evaluations of AI models (Evaluations, kind of system "AI model").',
      'DRAFT — aipolicy News articles of the category Technology & Innovation.',
      'DRAFT — Capabilities and benchmark results are shown as stated, with their source; never verified by aipolicy, combined into a score or ranked.',
    ],
    draws: [
      { id: 'models', dataset: 'ai-models', label: 'AI models', rule: 'Every AI model record. Topics by its own fields: model releases (all), open-weight (weights published), multimodal (more than one modality stated), benchmarks (results stated), capabilities (capabilities stated).' },
      { id: 'publications', dataset: 'research-publications', label: 'Research publications', rule: 'Publications whose topics include a frontier topic.' },
      { id: 'model_evaluations', dataset: 'evaluations', label: 'Evaluations of AI models', rule: 'Evaluation records whose kind of system is "AI model".' },
      { id: 'news', dataset: 'news', label: 'aipolicy News', rule: 'Published articles of the category Technology & Innovation.' },
    ],
    outputs: [
      { id: 'models', label: 'Model comparison table', kind: 'table', description: 'DRAFT — Published AI models with developer, announcement date, modalities, weights, licence and the benchmark results as stated with their source. In alphabetical order of developer and model; never ranked.', params: ['developer', 'weights_access'] },
      { id: 'developers', label: 'Developer profiles', kind: 'profiles', description: 'DRAFT — Per developer: its published models, first and latest announcement, and open or closed weights as stated.' },
      ...COMMON_OUTPUTS, summary('summary', 'Technical development summary'),
    ],
    aiTask: 'observatories.frontier_ai.summary', aiOutputs: ['Technical development summaries'], own: ['ai-models', 'research-publications'],
  },
  {
    slug: 'ai-safety', id: 'ai-safety-observatory', position: 2, name: 'AI Safety & Alignment Observatory', short: 'AI Safety & Alignment', wording: 'draft',
    monitors: ['AI alignment research', 'AI safety research', 'Interpretability', 'Robustness', 'Evaluation methodologies', 'Control and oversight', 'Human supervision', 'Agentic AI risks', 'Model evaluations', 'Safety frameworks', 'Responsible AI research'],
    inclusion: [
      'DRAFT — Research publications classified under a safety or alignment topic.',
      'DRAFT — Every published evaluation and audit of an AI system (Evaluations).',
      'DRAFT — Standards Implementation records (how safety and risk-management standards are taken up).',
      'DRAFT — Law & Standards records whose title or summary names a safety framework, a safety evaluation or safety research (written keyword rules).',
      'DRAFT — aipolicy News articles of the category AI Safety & Ethics.',
    ],
    draws: [
      { id: 'publications', dataset: 'research-publications', label: 'Research publications', rule: 'Publications whose topics include a safety or alignment topic.' },
      { id: 'evaluations', dataset: 'evaluations', label: 'Evaluations and audits', rule: 'Every evaluation record: topic "evaluations and audits"; also "model evaluations" where the kind of system is an AI model or an AI system.' },
      { id: 'standards', dataset: 'standards-implementation', label: 'Standards implementation', rule: 'Every Standards Implementation record: topic "safety frameworks".' },
      { id: 'frameworks', dataset: 'law-and-standards', label: 'Safety frameworks in Law & Standards', rule: 'Law & Standards records whose title or summary matches the keyword rules of safety frameworks, safety research, evaluation methods or model evaluations.' },
      { id: 'news', dataset: 'news', label: 'aipolicy News', rule: 'Published articles of the category AI Safety & Ethics.' },
    ],
    outputs: [
      { id: 'research', label: 'Research records', kind: 'table', description: 'DRAFT — Published research publications of the observatory\'s topics, newest first, with their bibliographic metadata.', params: ['topic', 'page', 'pageSize'] },
      { id: 'evaluations', label: 'Evaluation comparison', kind: 'comparison', description: 'DRAFT — Published evaluations side by side by evaluator and kind of system, with what each report states (method, results, limitations) — never a score.' },
      ...COMMON_OUTPUTS, summary('summary', 'Safety and alignment briefing'),
    ],
    aiTask: 'observatories.ai_safety.summary', aiOutputs: ['Safety development summaries', 'Safety and alignment briefings'], own: ['research-publications'],
  },
  {
    slug: 'ai-risk', id: 'ai-risk-observatory', position: 3, name: 'AI Risk Intelligence Observatory', short: 'AI Risk Intelligence', wording: 'draft',
    monitors: ['AI-related systemic risks', 'Cybersecurity risks', 'Biological and chemical misuse risks', 'Autonomous system risks', 'Misinformation and manipulation', 'Algorithmic discrimination', 'Concentration of AI power', 'Critical infrastructure risks', 'AI incidents and failures'],
    inclusion: [
      'DRAFT — Every published AI Incident Map case: a DOCUMENTED EVENT (a harm its sources document), category "AI incidents and failures" and, where the case codes discrimination, "algorithmic discrimination".',
      'DRAFT — Every published Enforcement & Litigation record: a DOCUMENTED EVENT (a legal action was taken — never a finding of wrongdoing unless a deciding body found one); categories by written keyword rules.',
      'DRAFT — AI models with a risk stated by a source: a POTENTIAL RISK, in the categories the source states.',
      'DRAFT — Evaluations of bias and fairness: a POTENTIAL RISK (a test result under test conditions).',
      'DRAFT — Research publications classified under a risk topic: NOT CLASSIFIED until a person decides whether each describes a documented event, a potential risk or a speculative scenario.',
      'DRAFT — The kind of evidence is a field of every record, set by these written rules or by a person; never by AI.',
    ],
    draws: [
      { id: 'incidents', dataset: 'incident-map', label: 'AI Incident Map cases', rule: 'Every case. Documented event. Categories: AI incidents and failures; algorithmic discrimination where its harm types include discrimination.' },
      { id: 'enforcement', dataset: 'enforcement', label: 'Enforcement & Litigation', rule: 'Every record. Documented event (the legal action). Categories by the keyword rules of the risk taxonomy over title and summary.' },
      { id: 'models', dataset: 'ai-models', label: 'Risks stated for AI models', rule: 'AI model records with at least one risk stated by a source. Potential risk; the categories the source states.' },
      { id: 'evaluations', dataset: 'evaluations', label: 'Bias and fairness evaluations', rule: 'Evaluation records of the category bias and fairness. Potential risk; algorithmic discrimination.' },
      { id: 'publications', dataset: 'research-publications', label: 'Risk research', rule: 'Publications whose topics include a risk topic. Not classified until a person decides.' },
    ],
    outputs: [
      { id: 'classifications', label: 'Risk classifications', kind: 'table', description: 'DRAFT — Every published record with its risk categories and its kind of evidence (documented event, potential risk, speculative scenario, or not classified) and the basis of each (the written rule or a person).', params: ['category', 'evidence', 'dataset', 'page', 'pageSize'] },
      { id: 'indicators', label: 'Risk indicators', kind: 'counts', description: 'DRAFT — Published records per risk category, kind of evidence and year. Counts of records held, not measures of how often a risk occurs.' },
      ...COMMON_OUTPUTS,
      { id: 'early_warning', label: 'Evidence-based early-warning signals', kind: 'summary', description: 'DRAFT — Defined by the Analysis engine (WP3.3: signals with an evidence trail, written rules). Not produced by this observatory.' },
      summary('summary', 'Emerging-risk summary'),
    ],
    aiTask: 'observatories.ai_risk.summary', aiOutputs: ['Emerging-risk summaries'], own: ['ai-models', 'research-publications'],
  },
  {
    slug: 'ai-geopolitics', id: 'ai-geopolitics-observatory', position: 4, name: 'AI Policy Pipeline Observatory', short: 'AI Policy Pipeline', wording: 'draft',
    monitors: ['US–China AI competition', 'European AI strategy', 'AI developments in other major economies', 'International AI diplomacy', 'AI export controls', 'Semiconductor and compute policy', 'AI industrial policy', 'Strategic AI investments', 'International cooperation', 'National AI strategies'],
    inclusion: [
      'DRAFT — Law & Standards national AI strategies and action plans: "national AI strategies"; also "European AI strategy" for the EU and its member states, "AI in other major economies" for the other G20 economies.',
      'DRAFT — Law & Standards agreements (treaties, declarations, partnerships, recommendations): "international cooperation"; declarations also "international AI diplomacy".',
      'DRAFT — Law & Standards records whose title or summary matches the keyword rules of export controls, semiconductor and compute policy, industrial policy or US–China competition.',
      'DRAFT — Research publications classified under a geopolitics topic; aipolicy News articles of the category Global AI Politics.',
    ],
    draws: [
      { id: 'strategies', dataset: 'law-and-standards', label: 'National AI strategies and action plans', rule: 'Law & Standards records of kind policy and type national AI strategy or action plan.' },
      { id: 'agreements', dataset: 'law-and-standards', label: 'International agreements', rule: 'Law & Standards records of kind agreement.' },
      { id: 'instruments', dataset: 'law-and-standards', label: 'Export-control, compute and industrial-policy instruments', rule: 'Law & Standards records whose title or summary matches the keyword rules of export controls, semiconductor and compute policy, industrial policy or US–China competition.' },
      { id: 'publications', dataset: 'research-publications', label: 'Research publications', rule: 'Publications whose topics include a geopolitics topic.' },
      { id: 'news', dataset: 'news', label: 'aipolicy News', rule: 'Published articles of the category Global AI Politics.' },
    ],
    outputs: [
      { id: 'country_profile', label: 'Country profiles', kind: 'profiles', description: 'DRAFT — One country: its published strategies, agreements and instruments by topic, with dates and sources. A list of records, not an assessment.', params: ['country'] },
      ...COMMON_OUTPUTS, summary('summary', 'International policy summary and strategic briefing'),
    ],
    aiTask: 'observatories.ai_geopolitics.summary', aiOutputs: ['International policy summaries', 'Strategic intelligence briefings'], own: ['research-publications'],
  },
  {
    slug: 'ai-socioeconomic', id: 'ai-socioeconomic-observatory', position: 5, name: 'AI & Society Observatory', short: 'AI & Society', wording: 'draft',
    monitors: ['AI and employment', 'Productivity', 'Inequality', 'Education', 'Welfare states', 'Public administration', 'Labour markets', 'Economic growth', 'Public services', 'Social protection', 'Political and societal consequences'],
    inclusion: [
      'DRAFT — Algorithm Register entries whose policy area the official register STATES (or a person confirmed) is social benefits, employment, education, administration, public services, health, tax, housing or the economy; keyword-rule codes are not used.',
      'DRAFT — Every published Impact Assessment and Governance Implementation value: "public administration".',
      'DRAFT — AI Incident Map cases in the sectors social benefits, employment, education, public services, health, housing and tax.',
      'DRAFT — Research publications classified under a socioeconomic topic; aipolicy News articles of the categories AI & Society and AI Business.',
    ],
    draws: [
      { id: 'register', dataset: 'algorithm-register', label: 'Public-sector AI uses', rule: 'Algorithm Register entries with a stated policy area (basis: the register\'s own field or a person) in the written mapping of policy areas to topics.' },
      { id: 'assessments', dataset: 'impact-assessments', label: 'Impact assessments', rule: 'Every Impact Assessment record: public administration.' },
      { id: 'governance', dataset: 'governance-implementation', label: 'Governance implementation', rule: 'Every Governance Implementation value: public administration.' },
      { id: 'incidents', dataset: 'incident-map', label: 'Incidents in social sectors', rule: 'Incident Map cases whose sector is in the written mapping of sectors to topics.' },
      { id: 'publications', dataset: 'research-publications', label: 'Research publications', rule: 'Publications whose topics include a socioeconomic topic.' },
      { id: 'news', dataset: 'news', label: 'aipolicy News', rule: 'Published articles of the categories AI & Society and AI Business.' },
    ],
    outputs: [
      { id: 'research', label: 'Research database', kind: 'table', description: 'DRAFT — Published research publications of the observatory\'s topics with their bibliographic metadata.', params: ['topic', 'page', 'pageSize'] },
      ...COMMON_OUTPUTS, summary('summary', 'Socioeconomic impact summary'),
    ],
    aiTask: 'observatories.ai_socioeconomic.summary', aiOutputs: ['Socioeconomic impact summaries', 'Evidence-based policy analysis'], own: ['research-publications'],
  },
  {
    slug: 'ai-research', id: 'ai-research-observatory', position: 6, name: 'AI Research Intelligence Observatory', short: 'AI Research Intelligence', wording: 'draft',
    monitors: ['Academic publications', 'Working papers', 'Research reports', 'Scientific conferences', 'Institutional research', 'New research methodologies', 'Major research debates', 'Emerging academic topics'],
    inclusion: [
      'DRAFT — Every published research publication, with its bibliographic metadata as published, its type (journal article, conference paper, preprint, working paper, report) and its topics in the six observatories.',
      'DRAFT — aipolicy News articles of the category AI Research.',
    ],
    draws: [
      { id: 'publications', dataset: 'research-publications', label: 'Research publications', rule: 'Every publication. Topics: its type (journal article and conference paper: academic publications; conference paper: scientific conferences; preprint and working paper: working papers; report: research reports) and its topic codes of this observatory.' },
      { id: 'news', dataset: 'news', label: 'aipolicy News', rule: 'Published articles of the category AI Research.' },
    ],
    outputs: [
      { id: 'bibliography', label: 'Research database and bibliographic information', kind: 'table', description: 'DRAFT — Published publications with authors, venue, date, DOI or arXiv identifier and their topics in all six observatories.', params: ['topic', 'type', 'page', 'pageSize'] },
      { id: 'institutions', label: 'Institutional research profiles', kind: 'profiles', description: 'DRAFT — Per institution (as the publications give their affiliations): its published publications and their topics. In alphabetical order; not a ranking.' },
      ...COMMON_OUTPUTS, summary('summary', 'Research summary'),
    ],
    aiTask: 'observatories.ai_research.summary', aiOutputs: ['Research summaries'], own: ['research-publications'],
  },
];

export const intelObservatory = (slug: string) => INTEL_OBSERVATORIES.find((o) => o.slug === slug || o.id === slug) ?? null;
export const INTEL_OBSERVATORY_IDS = INTEL_OBSERVATORIES.map((o) => o.id);
