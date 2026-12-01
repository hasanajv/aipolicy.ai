// Which papers the AI Research Intelligence observatory keeps (owner rule of 1 Dec 2026: "no garbage"; docs/OBSERVATORIES.md
// §31). A WRITTEN rule over the title and the abstract as published, versioned, the same for every source (OpenAlex and the
// arXiv listings). No AI. The first collection kept 299 papers by the v1 rule (an OpenAlex query match, or for arXiv an
// admitting topic); a manual sample showed most OpenAlex matches were off-topic (crop-disease detection, ultrasound
// models, 3D animation) because the search engine stems words. Rule v2:
//
//   A paper is kept when (1) it is in English (the keyword rules are written in English; other languages wait for a
//   person) and (2) it names AI — an AI term in its title or abstract — and (3) it is about AI policy — a POLICY term in its
//   title, or at least two different POLICY terms in its abstract when the title itself names AI. Generic words that also
//   have technical meanings (risk, bias, policy, safety, transparent, explainable) are not POLICY terms on their own.
//
// Topics are still assigned by the taxonomy's keyword rules (taxonomy.ts); only the POLICY_TOPICS count in the
// observatory's topic charts (the others classify, they do not describe the field: "reasoning", "benchmark", "LLM").
export const RELEVANCE_VERSION = 2;

/** The topics that describe AI-policy research (the observatory's charts count these only). */
export const POLICY_TOPICS = [
  'ai_governance_regulation', 'privacy_copyright',
  'alignment', 'safety_research', 'interpretability', 'evaluation_methods', 'control_oversight', 'human_supervision', 'agentic_risks', 'safety_frameworks', 'model_evaluations', 'evaluations_and_audits', 'responsible_ai',
  'systemic_risk', 'cyber_risk', 'bio_chem_misuse', 'autonomous_systems_risk', 'misinformation_manipulation', 'algorithmic_discrimination', 'power_concentration', 'critical_infrastructure',
  'us_china_competition', 'european_strategy', 'ai_diplomacy', 'export_controls', 'semiconductors_compute_policy', 'industrial_policy', 'national_strategies', 'international_cooperation',
  'employment', 'productivity', 'inequality', 'welfare_state', 'public_administration', 'labour_markets', 'public_services', 'social_protection', 'political_societal',
];

const AI_CAPS = /\b(AI|A\.I\.|LLMs?|GenAI|GPT-?\d?)\b/;
const AI_WORDS = /\b(artificial intelligence|machine learning|deep learning|large language models?|foundation models?|generative AI|language models?|chatbots?|AI agents?|agentic AI|algorithmic|automated decision[- ]making|neural networks?)\b/i;
const AI = { test: (s: string) => AI_CAPS.test(s) || AI_WORDS.test(s) };
const POLICY = /\b(governance|governing|regulat\w*|legislat\w*|AI law|the law|legal|lawmakers?|policy-?makers?|public polic(y|ies)|AI polic(y|ies)|technology polic(y|ies)|rights|accountab\w*|liabilit\w*|audit(s|ing)?|oversight|AI safety|safety of AI|alignment|misaligned|misuse|harms|harmful|misinformation|disinformation|deepfakes?|discriminat\w*|fairness|privacy|data protection|copyright|intellectual property|labou?r markets?|employment|jobs|workers|workforce|inequalit\w*|public (sector|administration|services?)|welfare|democra\w*|elections?|export controls?|semiconductors?|national security|geopolit\w*|sovereign\w*|standardi[sz]ation|certification|red[- ]teaming|jailbreak\w*|dangerous capabilit\w*|catastrophic|existential|ethics|ethical|trustworth\w*|responsible AI|societal|social impact|economic impact|AI risks?|risks of (AI|artificial intelligence)|mechanistic interpretability)\b/i;
const POLICY_ALL = new RegExp(POLICY.source, 'gi');
/** Distinct policy terms in a text (lower case). */
const policyTerms = (s: string) => new Set([...s.matchAll(POLICY_ALL)].map((m) => m[0].toLowerCase()));
const FOLD = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

export interface RelevanceInput { title: string; abstract?: string | null; language?: string | null; topics?: string[] }
export interface RelevanceResult { keep: boolean; reason: string }

/** The written relevance rule v2 (see the header). */
export function policyRelevant(p: RelevanceInput): RelevanceResult {
  const title = FOLD(p.title ?? ''), abs = FOLD(p.abstract ?? '');
  if (p.language && !/^en\b/i.test(p.language)) return { keep: false, reason: `language ${p.language}: the keyword rules are written in English` };
  if (/[Ѐ-ӿ֐-ۿ฀-๿぀-ヿ㐀-鿿가-힯]/.test(title)) return { keep: false, reason: 'title not in English: the keyword rules are written in English' };
  const aiTitle = AI.test(title), aiAny = aiTitle || AI.test(abs);
  if (!aiAny) return { keep: false, reason: 'no AI term in the title or abstract' };
  if (POLICY.test(title)) return { keep: true, reason: `AI term and a policy term in the title${aiTitle ? '' : ' (AI term in the abstract)'}` };
  const inAbstract = policyTerms(abs);
  if (aiTitle && inAbstract.size >= 2) return { keep: true, reason: `AI term in the title and two or more policy terms in the abstract (${[...inAbstract].slice(0, 3).join(', ')})` };
  return { keep: false, reason: 'no policy term in the title, and fewer than two in the abstract of a paper whose title names AI' };
}
