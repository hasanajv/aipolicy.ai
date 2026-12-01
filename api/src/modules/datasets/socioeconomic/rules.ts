// The written rules of the evidence tracker (docs/OBSERVATORIES.md §30.2): which Research Publications records are
// empirical studies of AI's socioeconomic effects, and their method, outcomes, countries, sample and finding — by rules
// over the title and the abstract as published. No AI; a person checks every coding against the paper.
//
// INCLUSION (all must hold; a publication that fails one is never queued):
//   1. it names AI (AI_RULE) in its title or abstract;
//   2. its abstract is held (the method cannot be read otherwise);
//   3. a socioeconomic outcome rule matches (OUTCOME_RULES) — or the record carries a socioeconomic topic of the taxonomy;
//   4. an empirical method rule matches (METHOD_RULES, first match wins: RCT, quasi-experiment, administrative data, survey,
//      modelling);
//   5. it is not a review, commentary or opinion piece (NOT_EMPIRICAL), not a study of attitudes or perceptions (ATTITUDES:
//      those belong to the public-opinion tracker), and not a self-deposited record without screening (DOI prefix 10.5281,
//      Zenodo).
//   An outcome counts only when its words appear in the title or in a sentence of the abstract that also names AI.
// RELEVANCE THRESHOLD: rules 1–4 must match the ABSTRACT or title; a topic of the taxonomy alone does not admit a paper.

const AI_WORDS = /\b(artificial intelligence|generative AI|large language models?|machine learning|chatbots?|copilot|AI-powered|AI-based)\b/i;
const AI_ACRONYMS = /\b(AI|GenAI|LLMs?|ChatGPT|GPT-\d\w*)\b/;
/** Names AI: the words in any case, the acronyms in capitals only. */
export const AI_RULE = { test: (s: string) => AI_WORDS.test(s) || AI_ACRONYMS.test(s) };
export const NOT_EMPIRICAL = /\b(systematic review|literature review|scoping review|meta-analysis|a review of|we review|commentary|editorial|perspective|viewpoint|opinion|essay|position paper|policy brief|book review|conceptual (paper|framework)|theoretical framework)\b/i;
/** Studies of what people think of AI, not of its effects (left to the public-opinion tracker). */
export const ATTITUDES = /\b(attitudes?|perceptions?|perceived|acceptance|trust in|willingness|intentions? to (use|adopt)|satisfaction|opinions?)\b/i;
export const METHOD_RULES: [string, RegExp][] = [
  ['rct', /\b(randomi[sz]ed (controlled )?(trial|experiment|evaluation)|RCT|field experiment|online experiment|preregistered experiment|randomly (assigned|exposed|allocated)|random assignment)\b/i],
  ['quasi_experiment', /\b(difference[- ]in[- ]differences?|regression discontinuity|instrumental variables?|natural experiment|event[- ]study|staggered (introduction|rollout|adoption)|synthetic control|quasi[- ]experiment\w*)\b/i],
  ['administrative_data', /\b(administrative (data|records|registers?)|register data|registry data|payroll (data|records)|matched employer[- ]employee data|linked employer|(online )?job postings? data|vacancy data|firm-level (panel )?data|platform data)\b/i],
  ['survey', /\b(nationally representative|survey (data|of|responses)|we survey(ed)?|surveying|[0-9][0-9,]* respondents|questionnaire survey)\b/i],
  ['modelling', /\b(task[- ]based model|general equilibrium|exposure (index|measure|scores?)|we (simulate|calibrate)|simulation model|occupational exposure)\b/i],
];
export const OUTCOME_RULES: [string, RegExp][] = [
  ['employment', /\b(employment|unemployment|jobs?|labou?r (market|demand|supply)|hiring|hours worked|job loss(es)?|displacement)\b/i],
  ['productivity', /\b(productivity|output per|task completion|performance of workers|worker performance|time saved|time savings|efficiency gains?|total factor productivity|GDP)\b/i],
  ['wages', /\b(wages?|earnings|salar(y|ies)|income)\b/i],
  ['inequality', /\b(inequalit(y|ies)|gender gap|disparit(y|ies)|distributional)\b/i],
  ['education', /\b(students?|learning outcomes?|education(al)?|schools?|teachers?|tutor(ing|s)?|test scores?)\b/i],
  ['public_services', /\b(public (administration|services?|sector)|government agenc(y|ies)|civil serv(ice|ants))\b/i],
  ['welfare', /\b(welfare|social (protection|security|assistance|benefits))\b/i],
];
/** Taxonomy topics of Research Publications → outcomes (only used together with an outcome rule on the text). */
export const TOPIC_OUTCOME: Record<string, string> = { employment: 'employment', labour_markets: 'employment', productivity: 'productivity', economic_growth: 'productivity', inequality: 'inequality',
  education: 'education', public_administration: 'public_services', public_services: 'public_services', welfare_state: 'welfare', social_protection: 'welfare' };
const COUNTRIES: Record<string, string> = {
  'United States': 'US', 'U.S.': 'US', USA: 'US', 'United Kingdom': 'GB', UK: 'GB', Britain: 'GB', Germany: 'DE', France: 'FR', Italy: 'IT', Spain: 'ES', Netherlands: 'NL', Denmark: 'DK',
  Sweden: 'SE', Norway: 'NO', Finland: 'FI', Poland: 'PL', Portugal: 'PT', Ireland: 'IE', Belgium: 'BE', Austria: 'AT', Switzerland: 'CH', Canada: 'CA', Mexico: 'MX', Brazil: 'BR',
  Chile: 'CL', Colombia: 'CO', Argentina: 'AR', China: 'CN', Japan: 'JP', Korea: 'KR', India: 'IN', Indonesia: 'ID', Vietnam: 'VN', Philippines: 'PH', Turkey: 'TR', Türkiye: 'TR',
  Israel: 'IL', Nigeria: 'NG', Kenya: 'KE', Ghana: 'GH', 'South Africa': 'ZA', Egypt: 'EG', Australia: 'AU', 'New Zealand': 'NZ', Estonia: 'EE', Greece: 'GR', Hungary: 'HU',
  Czech: 'CZ', Romania: 'RO', Singapore: 'SG', Taiwan: 'TW', 'Saudi Arabia': 'SA', Pakistan: 'PK', Bangladesh: 'BD', Peru: 'PE', Uruguay: 'UY',
};
const ADJ: Record<string, string> = { American: 'US', British: 'GB', German: 'DE', French: 'FR', Italian: 'IT', Spanish: 'ES', Dutch: 'NL', Danish: 'DK', Swedish: 'SE', Norwegian: 'NO',
  Finnish: 'FI', Chinese: 'CN', Japanese: 'JP', Korean: 'KR', Indian: 'IN', Kenyan: 'KE', Nigerian: 'NG', Brazilian: 'BR', Canadian: 'CA', Mexican: 'MX', Australian: 'AU' };

export const methodOf = (text: string): string | null => METHOD_RULES.find(([, re]) => re.test(text))?.[0] ?? null;
/** Outcomes whose words appear in the title or in an abstract sentence that also names AI. */
export function outcomesOf(title: string, abstract = ''): string[] {
  const parts = [title, ...abstract.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z])/).filter((x) => AI_RULE.test(x))];
  return OUTCOME_RULES.filter(([, re]) => parts.some((x) => re.test(x))).map(([k]) => k);
}
export function countriesOf(text: string): string[] {
  const out = new Set<string>();
  for (const [n, c] of Object.entries(COUNTRIES)) if (new RegExp(`(^|[^\\p{L}])${n.replace(/\./g, '\\.')}($|[^\\p{L}])`, 'u').test(text)) out.add(c);
  for (const [n, c] of Object.entries(ADJ)) if (new RegExp(`\\b${n}\\b`).test(text)) out.add(c);
  if (/\b(\d+|several|multiple|many) countries\b|\bglobal(ly)?\b|cross-country/i.test(text) && out.size !== 1) out.add('XX');
  return [...out].sort();
}
/** The sample as the abstract states it: the first "<number> <words> <unit>" phrase. */
export function sampleOf(text: string): string | null {
  const m = /\b(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?(?: (?:million|thousand))?)\s+((?:[A-Za-z-]+\s){0,3}?(workers|employees|agents|students|firms|companies|developers|respondents|participants|professionals|adults|individuals|households|teachers|entrepreneurs|consultants|freelancers|occupations|schools|users|patients|programmers|countries))\b/i.exec(text);
  return m ? `${m[1]} ${m[2]}`.replace(/\s+/g, ' ').trim() : null;
}
/** The finding sentence of an abstract (first sentence that reports a result), used only where the licence allows reuse. */
export function findingSentence(abstract: string): string | null {
  const sentences = abstract.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z])/);
  const s = sentences.find((x) => /\b(we find|we found|we show|we document|we estimate that|our (results|findings) (show|suggest|indicate)|(results|findings) (show|suggest|indicate|reveal)|the (results|findings) (show|suggest|indicate|reveal))\b/i.test(x) && x.length >= 40);
  return s ? s.trim().slice(0, 1500) : null;
}
const METHOD_WORDS: Record<string, string> = { rct: 'a randomised controlled trial', quasi_experiment: 'a quasi-experimental design', survey: 'a survey', administrative_data: 'administrative data', modelling: 'a model or exposure measure' };
const OUTCOME_WORDS: Record<string, string> = { employment: 'employment', productivity: 'productivity', wages: 'wages and earnings', inequality: 'inequality', education: 'education and learning', public_services: 'public services', welfare: 'welfare and social protection' };
/** Our neutral description of the outcome measured (never its direction or size), from the coded fields. */
export const outcomeDescription = (method: string, outcomes: string[]) =>
  `Studies the relation between AI and ${outcomes.map((o) => OUTCOME_WORDS[o] ?? o).join(', ')}, using ${METHOD_WORDS[method] ?? method} (coded by written rule from the abstract; see the study for its results).`;

export interface EvidenceCoding { method: string; outcomes: string[]; countries: string[]; sample: string | null; matched: string }
/** Apply the inclusion rules to a publication; null when it is not admitted (with the reason). */
export function codePublication(p: { title: string; abstract: string | null; doi: string | null; topics: string[] }): { coding: EvidenceCoding | null; reason: string | null } {
  if (!p.abstract) return { coding: null, reason: 'no abstract held' };
  const text = `${p.title}. ${p.abstract}`;
  if (p.doi && /^10\.5281\//.test(p.doi)) return { coding: null, reason: 'self-deposited record (Zenodo)' };
  if (!AI_RULE.test(text)) return { coding: null, reason: 'does not name AI' };
  if (NOT_EMPIRICAL.test(p.title) || /\b(this (review|commentary|essay|editorial))\b/i.test(p.abstract) || NOT_EMPIRICAL.test(p.abstract.slice(0, 200))) return { coding: null, reason: 'review, commentary or opinion' };
  if (ATTITUDES.test(p.title)) return { coding: null, reason: 'a study of attitudes or perceptions (public-opinion tracker)' };
  const method = methodOf(text);
  if (!method) return { coding: null, reason: 'no empirical method stated' };
  const outcomes = outcomesOf(p.title, p.abstract);
  if (!outcomes.length) return { coding: null, reason: 'no socioeconomic outcome stated' };
  return { coding: { method, outcomes, countries: countriesOf(text), sample: sampleOf(p.abstract), matched: `${METHOD_RULES.find(([k]) => k === method)![1].exec(text)?.[0] ?? ''}; ${outcomes.join(', ')}` }, reason: null };
}
