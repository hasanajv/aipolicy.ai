// Which collected notices become CANDIDATES of the AI Procurement & Vendor Database (M3.6; docs/PROCUREMENT.md §3).
// Deterministic, written rules; no AI. A notice is selected when
//   (1) a STRONG term appears in its title or description (terms that name AI unambiguously, in several languages), or
//   (2) a WEAK term appears (words that are AI-related only in an IT context: "algorithm", "automated decision", the
//       capital abbreviations AI / KI / IA) AND the notice carries a classification code of software, IT services, data
//       processing or research (CPV, UNSPSC, US PSC or NAICS prefixes below).
// A short capital abbreviation (AI, KI, IA, ML, LLM) matches only in capitals and as a whole word, so "Ai" or "aid"
// never match. Matching folds accents and case otherwise. The rule that selected a notice is stored with the candidate
// (selection_basis) and shown to the reviewer. Selection only creates a candidate; a person decides.
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

export const STRONG_TERMS = [
  // English
  'artificial intelligence', 'machine learning', 'deep learning', 'neural network', 'large language model', 'LLM', 'generative AI', 'computer vision', 'facial recognition',
  'face recognition', 'natural language processing', 'chatbot', 'conversational AI', 'AI-based', 'AI-powered', 'AI-assisted', 'AI-driven', 'AI model', 'AI system', 'AI solution', 'AI platform',
  // German
  'künstliche Intelligenz', 'künstlicher Intelligenz', 'maschinelles Lernen', 'maschinellen Lernens', 'Gesichtserkennung', 'neuronale Netze', 'KI-gestützt', 'KI-basiert', 'KI-Lösung', 'KI-System',
  // French
  'intelligence artificielle', 'apprentissage automatique', 'reconnaissance faciale', 'réseau de neurones', 'agent conversationnel', 'IA générative',
  // Spanish / Portuguese / Italian
  'inteligencia artificial', 'aprendizaje automático', 'reconocimiento facial', 'inteligência artificial', 'aprendizagem automática', 'reconhecimento facial',
  'intelligenza artificiale', 'apprendimento automatico', 'riconoscimento facciale',
  // Dutch, Nordic, Polish, Czech, Romanian, Bulgarian, Greek
  'kunstmatige intelligentie', 'gezichtsherkenning', 'artificiell intelligens', 'maskininlärning', 'kunstig intelligens', 'maskinlæring', 'tekoäly', 'koneoppiminen',
  'sztuczna inteligencja', 'sztucznej inteligencji', 'uczenie maszynowe', 'umělá inteligence', 'umělé inteligence', 'strojové učení', 'inteligență artificială', 'inteligenta artificiala',
  'изкуствен интелект', 'τεχνητή νοημοσύνη',
];
export const WEAK_TERMS = [
  'AI', 'A.I.', 'KI', 'IA', 'ML', 'algorithm', 'algorithmic', 'automated decision', 'automated decision-making', 'predictive analytics', 'predictive model', 'risk scoring', 'profiling',
  'image recognition', 'speech recognition', 'text mining', 'robotic process automation', 'Algorithmus', 'Algorithmen', 'automatisierte Entscheidung', 'algorithme', 'décision automatisée',
  'algoritmo', 'algoritmi', 'decisión automatizada', 'algoritme', 'algorytm',
];
/** Classification-code prefixes of software, IT, data processing and research (scheme:prefix). */
export const CODE_PREFIXES = [
  'CPV:48',      // software packages and information systems
  'CPV:72',      // IT services: consulting, software development, Internet and support
  'CPV:73',      // research and development services
  'CPV:302',     // computer equipment and supplies
  'UNSPSC:43',   // information technology, broadcasting and telecommunications
  'UNSPSC:8111', // computer services
  'PSC:D', 'PSC:7', 'PSC:AJ',   // US product and service codes: IT services, IT products, R&D (general science and technology)
  'NAICS:5415', 'NAICS:5182', 'NAICS:5417',   // computer systems design, data processing, scientific R&D
];

type Rule = { term: string; re: RegExp };
const compile = (terms: string[]): Rule[] => terms.map((k) => {
  const t = k.trim();
  const caps = /^[A-Z.]{2,4}$/.test(t) || t === 'LLM';
  return { term: k, re: new RegExp(`(^|[^\\p{L}\\p{N}])${esc(fold(t))}(?=$|[^\\p{L}\\p{N}])`, caps ? 'u' : 'iu') };
});
const STRONG = compile(STRONG_TERMS), WEAK = compile(WEAK_TERMS);

export interface Selection { selected: boolean; strong: string[]; weak: string[]; codes: string[]; basis: string }
/** The deterministic selection rule over a notice's title, description and classification codes. */
export function selectNotice(i: { title?: string | null; description?: string | null; codes?: string[] }): Selection {
  const text = fold(`${i.title ?? ''} \n ${i.description ?? ''}`);
  const strong = STRONG.filter((r) => r.re.test(text)).map((r) => r.term);
  const weak = WEAK.filter((r) => r.re.test(text)).map((r) => r.term);
  const codes = (i.codes ?? []).filter((c) => CODE_PREFIXES.some((p) => c.toUpperCase().startsWith(p)));
  const selected = strong.length > 0 || (weak.length > 0 && codes.length > 0);
  const basis = !selected ? 'not selected'
    : strong.length ? `strong term(s): ${strong.join(', ')}${codes.length ? `; codes: ${[...new Set(codes)].slice(0, 6).join(', ')}` : ''}`
    : `weak term(s): ${weak.join(', ')} with IT/research code(s): ${[...new Set(codes)].slice(0, 6).join(', ')}`;
  return { selected, strong, weak, codes: [...new Set(codes)], basis };
}

/** The technology a keyword names (keyword rule; basis 'keyword_rule' until a person confirms). Null when none does. */
const TECH_RULES: [RegExp, string][] = [
  [/facial recognition|face recognition|gesichtserkennung|reconnaissance faciale|reconocimiento facial|reconhecimento facial|riconoscimento facciale|gezichtsherkenning|biometric/i, 'biometric_identification'],
  [/generative|large language model|\bLLM\b|IA g[ée]n[ée]rative/i, 'generative_ai'],
  [/chatbot|conversational|natural language|agent conversationnel|speech recognition|text mining/i, 'natural_language'],
  [/computer vision|image recognition/i, 'computer_vision'],
  [/automated decision|automatisierte Entscheidung|d[ée]cision automatis[ée]e|decisi[óo]n automatizada|risk scoring|profiling/i, 'automated_decision'],
  [/predictive/i, 'predictive_analytics'],
  [/robotic process automation/i, 'robotic_process_automation'],
  [/machine learning|deep learning|neural network|maschinell|apprentissage automatique|aprendizaje autom|apprendimento automatico|machinelearning|koneoppiminen|uczenie maszynowe/i, 'machine_learning'],
  [/gigafactor|supercomput|high.performance comput|GPU/i, 'ai_infrastructure'],
];
export function technologyByRule(text: string): string | null {
  const t = fold(text);
  for (const [re, tech] of TECH_RULES) if (re.test(t)) return tech;
  return null;
}
