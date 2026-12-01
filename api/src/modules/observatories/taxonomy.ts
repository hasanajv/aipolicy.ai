// aipolicy 2.0, Phase 3, WP3.1 — the topic taxonomy of the six intelligence observatories (spec Pillar 2, 2.1–2.6;
// docs/OBSERVATORIES.md §3). One code per topic, unique across the six; each with a definition (DRAFT wording) and the
// WRITTEN keyword rules that classify a text (a publication's title and abstract, a record's title and summary). No AI: a
// topic is assigned by the source's own category, by these rules, or by a person — and the record says which
// (rp_publications.topics_basis). The rules are versioned (TAXONOMY_VERSION); changing a rule is a code change with a
// changelog line in docs/OBSERVATORIES.md.
//
// Also here: the risk categories of the AI Risk Intelligence Observatory (shared by aim_models.risks_stated and
// obsv_risk_decisions, migration 290/291) and the fixed mappings from the codebooks of existing databases.

export const TAXONOMY_VERSION = 2;
// Changelog: v2 (1 Dec 2026) — two AI Research topics for the field's own subject, AI governance and law (the arXiv and
// OpenAlex items about regulation, policy, privacy and copyright matched no topic in v1); see also POLICY_RELEVANCE in
// datasets/research-publications/relevance.ts (which papers the AI Research observatory keeps).

export interface Topic { code: string; label: string; definition: string; keywords: string[] }
export type ObservatoryKey = 'frontier-ai' | 'ai-safety' | 'ai-risk' | 'ai-geopolitics' | 'ai-socioeconomic' | 'ai-research';

const t = (code: string, label: string, definition: string, keywords: string[]): Topic => ({ code, label, definition, keywords });

/** The topics of each observatory, in the order of the spec's "Monitor" list. */
export const TOPICS: Record<ObservatoryKey, Topic[]> = {
  'frontier-ai': [
    t('frontier_models', 'Frontier AI models', 'General-purpose models at or near the most capable published level, as their developers describe them.', ['frontier model', 'frontier models', 'foundation model', 'foundation models', 'general-purpose AI', 'general purpose AI', 'large language model', 'large language models', 'LLM', 'LLMs']),
    t('model_releases', 'Model releases', 'The announcement or release of a model by its developer.', ['model release', 'introducing', 'we release', 'we are releasing', 'model card', 'system card', 'technical report']),
    t('capabilities', 'Technical capabilities', 'What a model can do, as a source states it.', ['capabilities', 'capability', 'reasoning', 'emergent abilities', 'tool use', 'long context']),
    t('benchmarks', 'Performance benchmarks', 'Benchmark results and benchmark design, reported as stated.', ['benchmark', 'benchmarks', 'leaderboard', 'MMLU', 'GPQA', 'SWE-bench', 'HumanEval']),
    t('open_weight_models', 'Open-source and open-weight developments', 'Models whose weights are published, and open-source AI.', ['open-weight', 'open weights', 'open-weights', 'open-source model', 'open source model', 'open-source LLM', 'open models']),
    t('multimodal', 'Multimodal systems', 'Models working across text, images, audio or video.', ['multimodal', 'multi-modal', 'vision-language', 'vision language model', 'text-to-image', 'text-to-video', 'speech recognition', 'audio generation']),
    t('ai_infrastructure', 'AI infrastructure', 'Data centres, chips and the infrastructure that trains and serves models.', ['data center', 'data centre', 'datacenter', 'AI infrastructure', 'accelerator', 'GPU', 'GPUs', 'TPU']),
    t('compute', 'Compute developments', 'The compute used to train and run models.', ['compute', 'training compute', 'FLOP', 'FLOPs', 'scaling law', 'scaling laws']),
    t('technical_advances', 'Significant technical advances', 'New architectures and methods a source presents as a technical advance.', ['architecture', 'transformer', 'mixture of experts', 'mixture-of-experts', 'state space model', 'diffusion model']),
  ],
  'ai-safety': [
    t('alignment', 'AI alignment research', 'Research on making AI systems pursue intended goals and values.', ['alignment', 'misalignment', 'aligned', 'RLHF', 'reward hacking', 'reward model', 'value alignment', 'constitutional AI', 'scalable oversight']),
    t('safety_research', 'AI safety research', 'Research on preventing harm from AI systems.', ['AI safety', 'safety of AI', 'safe AI', 'safety-critical', 'catastrophic risk', 'safety research']),
    t('interpretability', 'Interpretability', 'Research on understanding the internal workings of models.', ['interpretability', 'interpretable', 'mechanistic', 'explainability', 'explainable AI', 'XAI', 'sparse autoencoder', 'feature attribution', 'probing']),
    t('robustness', 'Robustness', 'Behaviour under distribution shift, adversarial inputs and attacks.', ['robustness', 'robust', 'adversarial', 'jailbreak', 'jailbreaks', 'prompt injection', 'distribution shift', 'out-of-distribution']),
    t('evaluation_methods', 'Evaluation methodologies', 'How AI systems are tested, evaluated and red-teamed.', ['evaluation methodology', 'red teaming', 'red-teaming', 'dangerous capability', 'dangerous capabilities', 'capability evaluation', 'safety evaluation', 'evals']),
    t('control_oversight', 'Control and oversight', 'Keeping AI systems under control and their use under oversight.', ['AI control', 'oversight', 'shutdown', 'corrigibility', 'containment', 'sandbagging']),
    t('human_supervision', 'Human supervision', 'A person supervising, reviewing or able to override an AI system.', ['human oversight', 'human-in-the-loop', 'human in the loop', 'human supervision', 'human review', 'meaningful human control']),
    t('agentic_risks', 'Agentic AI risks', 'Risks of AI agents that plan and act autonomously.', ['agentic', 'AI agent', 'AI agents', 'autonomous agent', 'autonomous agents', 'agent safety']),
    t('model_evaluations', 'Model evaluations', 'Published evaluations of named AI models or systems.', ['model evaluation', 'pre-deployment evaluation', 'pre-deployment testing', 'system card', 'safety case']),
    t('evaluations_and_audits', 'Evaluations and audits of AI systems', 'Published evaluations, audits and peer reviews of AI and algorithmic systems of any kind.', ['audit', 'audits', 'auditing', 'algorithmic audit', 'peer review of the model']),
    t('safety_frameworks', 'Safety frameworks', 'Frameworks, policies and standards for developing and deploying AI safely.', ['safety framework', 'frontier safety', 'responsible scaling', 'preparedness framework', 'risk management framework', 'AI RMF', 'ISO/IEC 42001', 'code of practice']),
    t('responsible_ai', 'Responsible AI research', 'Research on fairness, accountability and transparency of AI.', ['responsible AI', 'trustworthy AI', 'AI ethics', 'fairness', 'accountability', 'transparency']),
  ],
  'ai-risk': [
    t('systemic_risk', 'AI-related systemic risks', 'Risks to systems as a whole (financial, social, political) from AI.', ['systemic risk', 'systemic risks', 'societal-scale', 'catastrophic', 'existential risk']),
    t('cyber_risk', 'Cybersecurity risks', 'AI used in or against cybersecurity; attacks on AI systems.', ['cybersecurity', 'cyber security', 'cyberattack', 'cyber attack', 'malware', 'vulnerability', 'vulnerabilities', 'offensive cyber', 'hacking']),
    t('bio_chem_misuse', 'Biological and chemical misuse risks', 'AI that could help create biological or chemical weapons.', ['biosecurity', 'bioweapon', 'bioweapons', 'biological weapon', 'chemical weapon', 'chemical weapons', 'CBRN', 'pathogen', 'pathogens']),
    t('autonomous_systems_risk', 'Autonomous system risks', 'Risks of autonomous vehicles, weapons and agents acting without a person.', ['autonomous weapon', 'autonomous weapons', 'lethal autonomous', 'autonomous vehicle', 'autonomous vehicles', 'self-driving', 'autonomous system', 'autonomous systems']),
    t('misinformation_manipulation', 'Misinformation and manipulation', 'AI-generated or AI-spread false content, deepfakes and manipulation.', ['misinformation', 'disinformation', 'deepfake', 'deepfakes', 'manipulation', 'synthetic media', 'influence operation', 'influence operations', 'persuasion']),
    t('algorithmic_discrimination', 'Algorithmic discrimination', 'Unequal treatment of people or groups by AI systems.', ['discrimination', 'discriminatory', 'bias', 'biased', 'fairness', 'disparate impact', 'racial bias', 'gender bias']),
    t('power_concentration', 'Concentration of AI power', 'Concentration of AI capability, compute or markets in few hands.', ['concentration of power', 'market concentration', 'market power', 'monopoly', 'antitrust', 'competition law', 'dominant position']),
    t('critical_infrastructure', 'Critical infrastructure risks', 'AI in or against energy, water, transport, health or financial infrastructure.', ['critical infrastructure', 'power grid', 'energy grid', 'water supply', 'financial stability', 'essential services']),
    t('incidents_failures', 'AI incidents and failures', 'Documented cases in which an AI system failed or caused harm.', ['incident', 'incidents', 'failure', 'failures', 'harm', 'harms', 'accident', 'malfunction']),
  ],
  'ai-geopolitics': [
    t('us_china_competition', 'US–China AI competition', 'Competition between the United States and China in AI, as the records state it.', ['US-China', 'U.S.-China', 'US–China', 'Sino-American', 'China and the United States', 'United States and China', 'strategic competition']),
    t('european_strategy', 'European AI strategy', 'The AI strategy and policy of the European Union and its member states.', ['European strategy', 'European Union', 'AI Continent', 'Digital Decade', 'AI Act', 'EU AI']),
    t('other_major_economies', 'AI in other major economies', 'National AI strategies and policy of other G20 economies.', []),
    t('ai_diplomacy', 'International AI diplomacy', 'Summits, declarations and negotiations between states on AI.', ['summit', 'declaration', 'diplomacy', 'Hiroshima', 'Bletchley', 'Seoul', 'Paris AI Action', 'Global Dialogue']),
    t('export_controls', 'AI export controls', 'Controls on exports of AI chips, models and technology.', ['export control', 'export controls', 'export administration', 'entity list', 'foreign direct product', 'diffusion rule', 'dual-use']),
    t('semiconductors_compute_policy', 'Semiconductor and compute policy', 'Public policy on chips, semiconductors and compute.', ['semiconductor', 'semiconductors', 'chips act', 'CHIPS', 'advanced computing', 'compute', 'supercomputer', 'supercomputing', 'AI factories', 'gigafactories']),
    t('industrial_policy', 'AI industrial policy', 'Public measures to build national AI industries.', ['industrial policy', 'industrial strategy', 'sovereign AI', 'national champion', 'domestic industry']),
    t('strategic_investment', 'Strategic AI investments', 'Public or strategic investment programmes in AI.', ['investment', 'investments', 'fund', 'funding programme', 'funding program', 'billion']),
    t('international_cooperation', 'International cooperation', 'Treaties, partnerships and cooperation between states on AI.', ['cooperation', 'co-operation', 'partnership', 'treaty', 'convention', 'memorandum of understanding', 'joint statement']),
    t('national_strategies', 'National AI strategies', 'National AI strategies and action plans.', ['national AI strategy', 'national strategy', 'AI strategy', 'action plan']),
  ],
  'ai-socioeconomic': [
    t('employment', 'AI and employment', 'Effects of AI on jobs and employment.', ['employment', 'jobs', 'job loss', 'job displacement', 'unemployment', 'automation of work', 'occupations']),
    t('productivity', 'Productivity', 'Effects of AI on productivity.', ['productivity', 'total factor productivity', 'efficiency gains']),
    t('inequality', 'Inequality', 'Effects of AI on income, wealth and other inequalities.', ['inequality', 'inequalities', 'wage gap', 'income distribution', 'digital divide']),
    t('education', 'Education', 'AI in education and the effects of AI on learning.', ['education', 'school', 'schools', 'students', 'teachers', 'learning outcomes', 'university admissions']),
    t('welfare_state', 'Welfare states', 'AI in welfare systems and benefits administration.', ['welfare', 'welfare state', 'benefits', 'social security', 'benefit fraud']),
    t('public_administration', 'Public administration', 'AI used by public authorities to administer.', ['public administration', 'public sector', 'government use of AI', 'algorithmic decision-making in government', 'e-government']),
    t('labour_markets', 'Labour markets', 'AI in hiring, work management and labour markets.', ['labour market', 'labor market', 'hiring', 'recruitment', 'workers', 'algorithmic management', 'gig economy', 'platform work']),
    t('economic_growth', 'Economic growth', 'Effects of AI on economic growth.', ['economic growth', 'GDP', 'macroeconomic', 'growth effects']),
    t('public_services', 'Public services', 'AI in health, transport and other public services.', ['public services', 'healthcare', 'health care', 'hospital', 'public transport', 'social services']),
    t('social_protection', 'Social protection', 'AI in social protection, pensions and assistance.', ['social protection', 'social assistance', 'pension', 'pensions', 'safety net']),
    t('political_societal', 'Political and societal consequences', 'Political and societal effects of AI (elections, democracy, trust).', ['democracy', 'election', 'elections', 'public trust', 'polarisation', 'polarization']),
  ],
  'ai-research': [
    t('academic_publications', 'Academic publications', 'Peer-reviewed journal articles and conference papers.', []),
    t('working_papers', 'Working papers and preprints', 'Working papers and preprints (not peer-reviewed).', []),
    t('research_reports', 'Research reports', 'Reports of research institutes and public bodies.', []),
    t('scientific_conferences', 'Scientific conferences', 'Papers presented at scientific conferences.', []),
    t('institutional_research', 'Institutional research', 'Research published by an institution under its own name.', []),
    t('research_methods', 'New research methodologies', 'Publications that present a new method or dataset for AI research.', ['we propose a new method', 'novel method', 'new dataset', 'we introduce a benchmark', 'methodology']),
    t('research_debates', 'Major research debates', 'Publications that are positions, critiques or surveys of a debate.', ['position paper', 'we argue', 'critique', 'debate', 'survey']),
    t('emerging_topics', 'Emerging academic topics', 'Topics a person marks as emerging; never assigned by a rule.', []),
    t('ai_governance_regulation', 'AI governance and regulation', 'Research on how AI is governed: law, regulation, public policy, standards and accountability of AI.', ['AI governance', 'governance of AI', 'governance of artificial intelligence', 'artificial intelligence governance', 'AI regulation', 'regulation of AI', 'regulating AI', 'regulation of artificial intelligence', 'AI policy', 'AI policies', 'AI law', 'AI Act', 'AI legislation', 'regulatory sandbox', 'algorithmic accountability', 'AI liability', 'AI standards', 'AI standardisation', 'AI standardization', 'AI auditing', 'AI audit']),
    t('privacy_copyright', 'Privacy, data protection and copyright', 'Research on personal data, privacy and intellectual property in AI.', ['data protection', 'GDPR', 'privacy-preserving', 'personal data', 'copyright', 'intellectual property', 'fair use', 'training data licensing', 'data governance']),
  ],
};

/** Every topic, by code. */
export const TOPIC_INDEX: Map<string, Topic & { observatory: ObservatoryKey }> = new Map(
  (Object.entries(TOPICS) as [ObservatoryKey, Topic[]][]).flatMap(([o, ts]) => ts.map((x) => [x.code, { ...x, observatory: o }] as const)));
for (const [o, ts] of Object.entries(TOPICS)) if (new Set(ts.map((x) => x.code)).size !== ts.length) throw new Error(`taxonomy: duplicate topic in ${o}`);
if (TOPIC_INDEX.size !== Object.values(TOPICS).reduce((a, ts) => a + ts.length, 0)) throw new Error('taxonomy: a topic code is used by two observatories');

/** The risk categories (codes = the ai-risk topics). The same list is a CHECK in migrations 290 and 291. */
export const RISK_CATEGORIES = TOPICS['ai-risk'].map((x) => x.code);
export const RISK_LABELS: Record<string, string> = Object.fromEntries(TOPICS['ai-risk'].map((x) => [x.code, x.label]));

/** The three kinds of risk evidence the AI Risk Intelligence Observatory keeps apart (spec 2.3). */
export const RISK_EVIDENCE = {
  documented_event: { label: 'Documented event', definition: 'Something that happened, documented by the record\'s sources (a harm that occurred, a legal action that was taken).' },
  potential_risk: { label: 'Potential risk', definition: 'A risk a source states or a test shows could occur (a model card\'s stated risk, a test result under test conditions); it has not been documented as having happened.' },
  speculative_scenario: { label: 'Speculative scenario', definition: 'A scenario a source describes as possible in the future, without documented events or tests behind it. Only a person assigns it.' },
} as const;
export type RiskEvidence = keyof typeof RISK_EVIDENCE;

/** Incident Map harm types (im_cases.harm_types) → risk categories. Every case is also an "AI incident or failure". */
export const HARM_TO_RISK: Record<string, string[]> = { discrimination: ['algorithmic_discrimination'] };

/** Algorithm Register policy areas the registers STATE (basis source_field or human_confirmed) → socioeconomic topics. */
export const POLICY_AREA_TO_TOPIC: Record<string, string[]> = {
  social_benefits: ['welfare_state', 'social_protection'], employment: ['employment', 'labour_markets'], education: ['education'],
  internal_administration: ['public_administration'], public_services_and_customer_contact: ['public_services', 'public_administration'], health: ['public_services'],
  tax_and_revenue: ['public_administration'], housing_and_planning: ['public_services'], economy_and_business: ['economic_growth'],
};
/** Incident Map sectors → socioeconomic topics. */
export const SECTOR_TO_TOPIC: Record<string, string[]> = {
  social_benefits: ['welfare_state', 'social_protection'], employment: ['employment', 'labour_markets'], education: ['education'],
  public_services: ['public_services'], health: ['public_services'], housing_and_planning: ['public_services'], tax_and_revenue: ['public_administration'],
};
/** Major economies other than the US, China and the EU (G20 members), for "AI in other major economies". */
export const OTHER_MAJOR_ECONOMIES = ['AR', 'AU', 'BR', 'CA', 'GB', 'ID', 'IN', 'JP', 'KR', 'MX', 'RU', 'SA', 'TR', 'ZA'];
export const EU_MEMBERS = ['AT', 'BE', 'BG', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'HU', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK'];

// ------------------------------------------------------------------ the keyword rule
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
/** Whole-word, accent- and case-insensitive; short upper-case tokens (AI, LLM, GPU) must match in capitals. */
function rule(k: string) {
  const caps = /^[A-Z0-9./+-]{2,6}s?$/.test(k.trim());
  return new RegExp(`(^|[^\\p{L}\\p{N}])${esc(fold(k.trim()))}(?=$|[^\\p{L}\\p{N}])`, caps ? 'u' : 'iu');
}
const COMPILED = new Map<string, RegExp[]>([...TOPIC_INDEX.values()].map((x) => [x.code, x.keywords.map(rule)]));

/**
 * The topics a text falls under by the written keyword rules, with the words that matched — in the taxonomy's order.
 * `within` limits the result to the topics of some observatories. Topics without keywords are never assigned by a rule.
 */
export function classifyText(text: string, within?: ObservatoryKey[]): { code: string; matched: string[] }[] {
  const f = fold(text ?? '');
  const out: { code: string; matched: string[] }[] = [];
  for (const [o, ts] of Object.entries(TOPICS) as [ObservatoryKey, Topic[]][]) {
    if (within && !within.includes(o)) continue;
    for (const x of ts) {
      const res = COMPILED.get(x.code)!;
      const hit = x.keywords.filter((_, i) => res[i]!.test(f));
      if (hit.length) out.push({ code: x.code, matched: hit });
    }
  }
  return out;
}

/** The SQL text-search pattern of a topic's keyword rules (case-insensitive POSIX regex, word boundaries \m \M), or null. */
export function topicRegex(code: string): string | null {
  const x = TOPIC_INDEX.get(code);
  if (!x || !x.keywords.length) return null;
  return `(${x.keywords.map((k) => `\\m${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\M`).join('|')})`;
}
