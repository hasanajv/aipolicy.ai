// The Intelligence Hub taxonomy: one definition of every status, type, sector, theme, region, grade and language,
// used by the database seed, the validators, the extraction prompt and the public methodology page.
import type { Db } from '../db.js';
import { COUNTRIES } from '../countries.js';

// ---------------------------------------------------------------- record kinds and subtypes
export const KINDS = ['legal', 'policy', 'discussion', 'consultation', 'enforcement', 'court', 'agreement', 'research'] as const;
export type Kind = (typeof KINDS)[number];

export const SUBTYPES: Record<Kind, Record<string, string>> = {
  legal: {
    law: 'Law (act of parliament)', regulation: 'Regulation', provision: 'AI provisions in existing legislation', draft: 'Draft legislation',
    bill: 'Parliamentary bill', government_proposal: 'Government regulatory proposal', executive_order: 'Executive order', decree: 'Decree',
    ministerial_regulation: 'Ministerial regulation', binding_decision: 'Binding regulatory decision', amendment: 'Regulatory amendment',
    guidance: 'Regulatory guidance', code_of_practice: 'Code of practice', standard: 'Standard',
    // the dividing rule (owner, 1 Dec 2026; migration 355): export controls and chip measures are governance instruments
    export_control: 'Export-control rule or listing (AI chips, chip-making equipment, model weights)', chip_policy: 'Chip subsidy or industrial-policy act',
  },
  policy: {
    national_ai_strategy: 'National AI strategy', digital_strategy: 'Digital transformation strategy', action_plan: 'National AI action plan',
    innovation_policy: 'AI innovation policy', public_sector_strategy: 'Public-sector AI strategy', rd_programme: 'AI research and development programme',
    compute_programme: 'National computing infrastructure programme', skills_strategy: 'AI skills and education strategy',
    responsible_ai_framework: 'Responsible AI framework', procurement_policy: 'Public procurement policy for AI', investment_programme: 'AI investment programme',
    guideline: 'Governance guidelines', policy_statement: 'Policy statement',
  },
  discussion: {
    parliamentary_debate: 'Parliamentary debate', ministerial_statement: 'Ministerial statement', parliamentary_question: 'Parliamentary question',
    committee_hearing: 'Committee hearing', party_position: 'Political party position', regulator_statement: 'Regulatory authority statement',
    public_sector_report: 'Public-sector report', stakeholder_submission: 'Official stakeholder submission', conference: 'Government-sponsored conference',
  },
  consultation: { public_consultation: 'Public consultation', government_consultation: 'Government consultation', call_for_evidence: 'Call for evidence' },
  enforcement: { enforcement_decision: 'Enforcement decision', investigation: 'Investigation', fine: 'Fine or sanction', order: 'Order or injunction' },
  court: { court_judgment: 'Court judgment', court_order: 'Court order', pending_case: 'Pending case' },
  agreement: { treaty: 'Treaty or convention', declaration: 'Declaration', recommendation: 'Recommendation or principles', partnership: 'Partnership or initiative', bilateral: 'Bilateral agreement', standardisation: 'International standard' },
  research: { national_institute: 'National AI institute', research_programme: 'Public research programme', innovation_hub: 'AI innovation hub', infrastructure: 'Public AI infrastructure', public_private: 'Public-private initiative', education: 'AI education and skills programme', compute: 'National AI compute initiative' },
};
export const ALL_SUBTYPES = Object.values(SUBTYPES).flatMap((x) => Object.keys(x));

// ---------------------------------------------------------------- statuses
// Legal status: an ordered lifecycle plus terminal states. Adoption ≠ entry into force ≠ full applicability.
export const LEGAL_STATUSES: Record<string, { label: string; definition: string; order: number; group: 'pre' | 'adopted' | 'applies' | 'ended' }> = {
  announced:            { order: 1,  group: 'pre',     label: 'Announced', definition: 'A public body has announced it will prepare the instrument; no text yet.' },
  under_consultation:   { order: 2,  group: 'pre',     label: 'Under consultation', definition: 'A text or outline is open for public or stakeholder consultation.' },
  drafted:              { order: 3,  group: 'pre',     label: 'Drafted', definition: 'A draft text has been published by the government or regulator.' },
  introduced:           { order: 4,  group: 'pre',     label: 'Introduced in parliament', definition: 'Formally introduced in a legislature.' },
  under_review:         { order: 5,  group: 'pre',     label: 'Under legislative review', definition: 'In committee, readings or negotiation between institutions.' },
  adopted:              { order: 6,  group: 'adopted', label: 'Adopted', definition: 'Finally approved by the competent body; not necessarily published or in force.' },
  published:            { order: 7,  group: 'adopted', label: 'Published', definition: 'Published in the official gazette or authoritative repository.' },
  in_force:             { order: 8,  group: 'applies', label: 'In force', definition: 'Legally in force; obligations may still apply later.' },
  partially_applicable: { order: 9,  group: 'applies', label: 'Partially applicable', definition: 'Some obligations apply; others have later application dates.' },
  fully_applicable:     { order: 10, group: 'applies', label: 'Fully applicable', definition: 'All obligations apply.' },
  amended:              { order: 11, group: 'applies', label: 'Amended', definition: 'In force in an amended version (see related amendments).' },
  repealed:             { order: 12, group: 'ended',   label: 'Repealed', definition: 'No longer in force because it was repealed.' },
  withdrawn:            { order: 13, group: 'ended',   label: 'Withdrawn', definition: 'Withdrawn before adoption.' },
  superseded:           { order: 14, group: 'ended',   label: 'Superseded', definition: 'Replaced by another instrument (see relationships).' },
  // Never law (lead decision D7 of 1 Dec 2026, docs/architecture/DECISIONS.md "Over-time and state-duties design decisions"):
  // until now a vetoed, rejected or lapsed bill could only be recorded as "withdrawn", which says something else.
  vetoed:               { order: 15, group: 'ended',   label: 'Vetoed', definition: 'Passed by the legislature and refused by the head of state or government; it did not become law.' },
  rejected:             { order: 16, group: 'ended',   label: 'Rejected', definition: 'Voted down or refused by the competent body; it did not become law.' },
  lapsed:               { order: 17, group: 'ended',   label: 'Lapsed', definition: 'Not adopted before the session or term ended; it did not become law.' },
};
export const POLICY_STATUSES: Record<string, string> = {
  announced: 'Announced', in_preparation: 'In preparation', under_consultation: 'Under consultation', adopted: 'Adopted or published',
  being_implemented: 'Being implemented', completed: 'Completed', expired: 'Expired', superseded: 'Superseded', withdrawn: 'Withdrawn',
};
export const CONSULTATION_STATUSES: Record<string, string> = { upcoming: 'Upcoming', open: 'Open', closed: 'Closed', outcome_published: 'Outcome published' };
export const CASE_STATUSES: Record<string, string> = { opened: 'Opened', pending: 'Pending', decided: 'Decided', appealed: 'Under appeal', final: 'Final', closed: 'Closed' };
export const AGREEMENT_STATUSES: Record<string, string> = { negotiation: 'In negotiation', adopted: 'Adopted', open_for_signature: 'Open for signature', in_force: 'In force', superseded: 'Superseded' };
export function statusesFor(kind: Kind): Record<string, string> {
  if (kind === 'legal') return Object.fromEntries(Object.entries(LEGAL_STATUSES).map(([k, v]) => [k, v.label]));
  if (kind === 'policy' || kind === 'research') return POLICY_STATUSES;
  if (kind === 'consultation') return CONSULTATION_STATUSES;
  if (kind === 'enforcement' || kind === 'court') return CASE_STATUSES;
  if (kind === 'agreement') return AGREEMENT_STATUSES;
  return {};
}
export const ALL_STATUSES = [...new Set([...Object.keys(LEGAL_STATUSES), ...Object.keys(POLICY_STATUSES), ...Object.keys(CONSULTATION_STATUSES), ...Object.keys(CASE_STATUSES), ...Object.keys(AGREEMENT_STATUSES)])];


// ---------------------------------------------------------------- sectors and themes
export const SECTORS: [string, string][] = [
  ['public_administration', 'Public administration'], ['social_protection', 'Social protection and welfare services'], ['employment', 'Employment and labour markets'],
  ['healthcare', 'Healthcare'], ['education', 'Education'], ['finance', 'Finance and banking'], ['criminal_justice', 'Criminal justice'],
  ['policing', 'Policing and surveillance'], ['migration', 'Immigration and border management'], ['defence', 'Defence and national security'],
  ['agriculture', 'Agriculture'], ['energy_climate', 'Energy and climate'], ['transport', 'Transportation'], ['media', 'Media and information'],
  ['elections', 'Elections and democracy'], ['consumer', 'Consumer protection'], ['data_protection', 'Data protection and privacy'],
];
export const THEMES: [string, string, string][] = [
  ['risk_based', 'Risk-based regulation', 'Obligations scale with the risk an AI system poses.'],
  ['transparency', 'Transparency', 'Disclosure that AI is used, explanations, labelling of AI-generated content.'],
  ['human_oversight', 'Human oversight', 'A person can monitor, intervene in or override an AI system.'],
  ['data_governance', 'Data governance', 'Quality, provenance and protection of data used by AI systems.'],
  ['accountability', 'Accountability', 'Documentation, audits, conformity assessment, liability.'],
  ['fundamental_rights', 'Fundamental rights', 'Non-discrimination, privacy, due process, impact assessments.'],
  ['algorithmic_discrimination', 'Algorithmic discrimination', 'Bias and unequal treatment by automated systems.'],
  ['automated_decisions', 'Automated decision-making', 'Decisions about people made or supported by algorithms.'],
  ['generative_ai', 'Generative AI', 'General-purpose and generative models, foundation models.'],
  ['ai_safety', 'AI safety', 'Frontier model safety, evaluations, incident reporting.'],
  ['public_sector_ai', 'Public-sector AI', 'Use of AI by governments and public services.'],
  ['sandbox', 'Regulatory sandboxes', 'Supervised testing environments for AI.'],
  ['biometrics', 'Biometrics and surveillance', 'Facial recognition, emotion recognition, remote biometric identification.'],
  ['standards', 'Standards and certification', 'Technical standards, conformity, certification schemes.'],
  ['innovation', 'Innovation and investment', 'Funding, compute, skills, research — innovation policy, not regulation.'],
  ['institutions', 'Institutional capacity', 'Creation or strengthening of bodies that govern AI.'],
];

// ---------------------------------------------------------------- institutions, developments, findings, grades
export const INSTITUTION_TYPES: Record<string, string> = {
  ministry: 'Ministry', ai_regulator: 'AI regulatory authority', data_protection_authority: 'Data protection authority', digital_regulator: 'Digital regulator',
  national_ai_office: 'National AI office', parliamentary_committee: 'Parliamentary committee', task_force: 'Government AI task force',
  standards_body: 'Standards organisation', research_institution: 'Research institution', oversight_body: 'Public-sector AI oversight body',
  independent_agency: 'Independent agency', court: 'Court', international_body: 'International organisation', other: 'Other',
};
export const DEVELOPMENT_CATEGORIES: Record<string, string> = {
  new_legislation: 'New legislation', legislative_proposal: 'Legislative proposal', status_change: 'Change of legal status', government_announcement: 'Government announcement',
  consultation: 'Regulatory consultation', court_decision: 'Court decision', enforcement: 'Enforcement action', strategy: 'National AI strategy',
  guidance: 'Regulatory guidance', institutional: 'Institutional development', international: 'International agreement', debate: 'Policy debate',
  implementation: 'Implementation update', report: 'Governance report',
};
export const FINDINGS: Record<string, { label: string; definition: string }> = {
  no_information: { label: 'No information found', definition: 'Our sources have not yet produced verified information. This says nothing about whether regulation exists.' },
  none_identified: { label: 'No regulation identified', definition: 'Researchers searched the official sources listed for this country and identified none. It may still exist.' },
  none_exists: { label: 'No regulation exists', definition: 'An official source confirms there is none (for example, a government statement). Cited.' },
  status_uncertain: { label: 'Exists, status uncertain', definition: 'Something exists but its legal status could not be established from official sources.' },
};
export const DIMENSIONS: Record<string, string> = {
  ai_law: 'AI-specific legislation', strategy: 'National AI strategy', framework: 'AI regulatory framework or guidelines', proposals: 'Active AI legislative proposals',
  institution: 'Dedicated AI supervisory institution', sandbox: 'AI regulatory sandbox', enforcement: 'Implementation or enforcement',
};
export const GRADES: Record<string, { label: string; definition: string }> = {
  A: { label: 'Official primary source', definition: 'Government, parliament, official gazette, regulator, court — the body that made or holds the instrument.' },
  B: { label: 'Official institutional or international organisation', definition: 'Publications of public institutions and international organisations (OECD, UNESCO, Council of Europe, UN).' },
  C: { label: 'Academic or research institution', definition: 'Universities, research institutes, established legal research organisations, think tanks.' },
  D: { label: 'Reputable media or specialist publication', definition: 'Major newspapers, wire services, AI policy and legal-technology outlets.' },
  E: { label: 'Other secondary source', definition: 'Any other source. Used only to find developments, never to establish legal status.' },
};
/** Grade of a source from its registry category. Not the same as factual certainty. */
export function gradeOf(category: string | null | undefined, tier?: number | null): 'A' | 'B' | 'C' | 'D' | 'E' {
  if (['government', 'regulator', 'parliament', 'court', 'gazette'].includes(category ?? '')) return 'A';
  if (['multilateral', 'standards'].includes(category ?? '')) return 'B';
  if (['research', 'civil_society'].includes(category ?? '')) return 'C';
  if (['wire', 'media', 'specialist'].includes(category ?? '')) return tier && tier <= 2 ? 'D' : 'D';
  return 'E';
}
export const CRAWL_METHODS: Record<string, string> = {
  feed: 'RSS or Atom feed', sitemap: 'XML sitemap', html_listing: 'Listing page (links)', pdf_index: 'Document repository (PDF links)',
  api: 'Public API', search: 'Search query (discovery)', browser: 'JavaScript page (headless browser, optional)',
};

// ---------------------------------------------------------------- languages: AI keywords for relevance pre-filtering
// Matching is case-insensitive; short tokens (AI, KI, IA) only as whole words. Add a language by adding a line.
export const LANGUAGES: Record<string, { name: string; terms: string[]; short?: string[] }> = {
  en: { name: 'English', terms: ['artificial intelligence', 'machine learning', 'algorithmic', 'automated decision', 'generative ai', 'ai act', 'ai system', 'foundation model', 'large language model'], short: ['ai'] },
  de: { name: 'German', terms: ['künstliche intelligenz', 'künstlicher intelligenz', 'maschinelles lernen', 'algorithm', 'automatisierte entscheidung', 'ki-verordnung', 'ki-gesetz', 'ki-system'], short: ['ki'] },
  fr: { name: 'French', terms: ['intelligence artificielle', 'apprentissage automatique', 'algorithm', 'décision automatisée', "système d'ia", 'ia générative'], short: ['ia'] },
  es: { name: 'Spanish', terms: ['inteligencia artificial', 'aprendizaje automático', 'algoritm', 'decisión automatizada', 'ia generativa'], short: ['ia'] },
  pt: { name: 'Portuguese', terms: ['inteligência artificial', 'aprendizagem automática', 'aprendizado de máquina', 'algoritm', 'decisão automatizada'], short: ['ia'] },
  it: { name: 'Italian', terms: ['intelligenza artificiale', 'apprendimento automatico', 'algoritm', 'decisione automatizzata'], short: ['ia'] },
  nl: { name: 'Dutch', terms: ['kunstmatige intelligentie', 'artificiële intelligentie', 'algoritm', 'geautomatiseerde besluitvorming', 'ai-verordening'], short: ['ai'] },
  sq: { name: 'Albanian', terms: ['inteligjenca artificiale', 'inteligjencës artificiale', 'inteligjencë artificiale', 'algoritm'], short: ['ia', 'ai'] },
  sr: { name: 'Serbian', terms: ['вештачка интелигенција', 'вештачке интелигенције', 'veštačka inteligencija', 'veštačke inteligencije', 'vještačka inteligencija', 'алгоритам'] },
  hr: { name: 'Croatian', terms: ['umjetna inteligencija', 'umjetne inteligencije', 'algoritam'] },
  bs: { name: 'Bosnian', terms: ['vještačka inteligencija', 'vještačke inteligencije', 'umjetna inteligencija', 'algoritam'] },
  zh: { name: 'Chinese', terms: ['人工智能', '算法', '生成式', '深度合成', '大模型'] },
  ja: { name: 'Japanese', terms: ['人工知能', 'アルゴリズム', '生成ai', 'ai事業者', 'ai法'] },
  ko: { name: 'Korean', terms: ['인공지능', '알고리즘', '생성형'] },
  ar: { name: 'Arabic', terms: ['الذكاء الاصطناعي', 'الذكاء الإصطناعي', 'خوارزم'] },
  ru: { name: 'Russian', terms: ['искусственный интеллект', 'искусственного интеллекта', 'искусственным интеллектом', 'алгоритм'] },
  uk: { name: 'Ukrainian', terms: ['штучний інтелект', 'штучного інтелекту', 'алгоритм'] },
  tr: { name: 'Turkish', terms: ['yapay zeka', 'yapay zekâ', 'algoritma'] },
  hi: { name: 'Hindi', terms: ['कृत्रिम बुद्धिमत्ता', 'आर्टिफिशियल इंटेलिजेंस', 'एआई'] },
};
const TERM_LIST = Object.values(LANGUAGES).flatMap((l) => l.terms.map((t) => t.toLowerCase()));
/** Cheap multilingual pre-filter: does this text mention AI at all? Short tokens (AI, KI, IA) only as capitalised whole words. */
export function mentionsAi(text: string | null | undefined): boolean {
  if (!text) return false;
  const low = text.toLowerCase();
  if (TERM_LIST.some((t) => low.includes(t))) return true;
  return /(^|[^A-Za-z])(AI|KI|IA|A\.I\.)([^A-Za-z]|$)/.test(text);
}
/** Rough language guess from the script and common words; the model's own detection overrides it. */
export function guessLanguage(text: string): string | null {
  const s = text.slice(0, 4000);
  const count = (re: RegExp) => (s.match(re) || []).length;
  if (count(/[一-鿿]/g) > 20 && count(/[぀-ヿ]/g) < 5) return 'zh';
  if (count(/[぀-ヿ]/g) > 10) return 'ja';
  if (count(/[가-힯]/g) > 10) return 'ko';
  if (count(/[؀-ۿ]/g) > 20) return 'ar';
  if (count(/[ऀ-ॿ]/g) > 20) return 'hi';
  if (count(/[Ѐ-ӿ]/g) > 20) return count(/[іїєґ]/g) > 3 ? 'uk' : /[ђћџљњ]/.test(s) ? 'sr' : 'ru';
  const w = ` ${s.toLowerCase().replace(/[^\p{L}\s]/gu, ' ')} `;
  const score: Record<string, number> = {};
  const words: Record<string, string[]> = {
    en: ['the', 'and', 'of', 'with', 'for'], de: ['der', 'die', 'und', 'mit', 'für'], fr: ['les', 'des', 'et', 'pour', 'dans'], es: ['los', 'las', 'del', 'para', 'por'],
    pt: ['os', 'das', 'não', 'para', 'com'], it: ['della', 'il', 'per', 'con', 'che'], nl: ['het', 'een', 'van', 'voor', 'met'], sq: ['dhe', 'të', 'për', 'në', 'një'],
    hr: ['je', 'i', 'za', 'od', 'su'], tr: ['ve', 'bir', 'için', 'ile', 'bu'],
  };
  for (const [l, ws] of Object.entries(words)) score[l] = ws.reduce((a, x) => a + (w.split(` ${x} `).length - 1), 0);
  const best = Object.entries(score).sort((a, b) => b[1] - a[1])[0]!;
  return best[1] >= 3 ? best[0] : null;
}

// ---------------------------------------------------------------- regions and organisations
const M49_SUB = (sub: string[]) => COUNTRIES.filter((c) => sub.includes(c.subregion)).map((c) => c.code);
export const EU = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE'];
const COE = ['AL', 'AD', 'AM', 'AT', 'AZ', 'BE', 'BA', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'GE', 'DE', 'GR', 'HU', 'IS', 'IE', 'IT', 'LV', 'LI', 'LT', 'LU', 'MT', 'MD', 'MC', 'ME', 'NL', 'MK', 'NO', 'PL', 'PT', 'RO', 'SM', 'RS', 'SK', 'SI', 'ES', 'SE', 'CH', 'TR', 'UA', 'GB'];
const OECD = ['AU', 'AT', 'BE', 'CA', 'CL', 'CO', 'CR', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IS', 'IE', 'IL', 'IT', 'JP', 'KR', 'LV', 'LT', 'LU', 'MX', 'NL', 'NZ', 'NO', 'PL', 'PT', 'SK', 'SI', 'ES', 'SE', 'CH', 'TR', 'GB', 'US'];
const MIDDLE_EAST = [...M49_SUB(['Western Asia']).filter((c) => !['AM', 'AZ', 'GE', 'CY'].includes(c)), 'EG', 'IR'];

interface Group { code: string; name: string; kind: 'region' | 'organisation'; definition: string; members: string[]; sourceUrl?: string; roles?: Record<string, string>; since?: Record<string, string> }
export const GROUPS: Group[] = [
  { code: 'eu', name: 'European Union', kind: 'region', definition: 'The 27 EU member states. EU law (for example the EU AI Act, a regulation) applies directly in each of them; it is recorded once, under EU, and shown on each member\'s profile as directly applicable EU law.', members: EU, sourceUrl: 'https://european-union.europa.eu/principles-countries-history/eu-countries_en' },
  { code: 'eea', name: 'European Economic Area', kind: 'organisation', definition: 'EU member states plus Iceland, Liechtenstein and Norway.', members: [...EU, 'IS', 'LI', 'NO'], sourceUrl: 'https://www.efta.int/eea' },
  { code: 'wider_europe', name: 'Wider Europe', kind: 'region', definition: 'Council of Europe member states that are not EU members.', members: COE.filter((c) => !EU.includes(c)) },
  { code: 'western_balkans', name: 'Western Balkans', kind: 'region', definition: 'Albania, Bosnia and Herzegovina, Kosovo, Montenegro, North Macedonia and Serbia — the grouping used in EU enlargement policy.', members: ['AL', 'BA', 'XK', 'ME', 'MK', 'RS'] },
  { code: 'north_america', name: 'North America', kind: 'region', definition: 'UN M49 Northern America: Canada and the United States (Mexico is in Latin America).', members: M49_SUB(['Northern America']) },
  { code: 'latin_america', name: 'Latin America and the Caribbean', kind: 'region', definition: 'UN M49 Latin America and the Caribbean (Caribbean, Central America, South America).', members: M49_SUB(['Caribbean', 'Central America', 'South America']) },
  { code: 'east_asia', name: 'East Asia', kind: 'region', definition: 'UN M49 Eastern Asia.', members: M49_SUB(['Eastern Asia']) },
  { code: 'south_asia', name: 'South Asia', kind: 'region', definition: 'UN M49 Southern Asia.', members: M49_SUB(['Southern Asia']) },
  { code: 'southeast_asia', name: 'Southeast Asia', kind: 'region', definition: 'UN M49 South-eastern Asia.', members: M49_SUB(['South-eastern Asia']) },
  { code: 'central_asia', name: 'Central Asia', kind: 'region', definition: 'UN M49 Central Asia.', members: M49_SUB(['Central Asia']) },
  { code: 'middle_east', name: 'Middle East', kind: 'region', definition: 'UN M49 Western Asia without Armenia, Azerbaijan, Cyprus and Georgia, plus Egypt and Iran. There is no single official definition; this one is stated so comparisons can be reproduced.', members: MIDDLE_EAST },
  { code: 'north_africa', name: 'North Africa', kind: 'region', definition: 'UN M49 Northern Africa.', members: M49_SUB(['Northern Africa']) },
  { code: 'sub_saharan_africa', name: 'Sub-Saharan Africa', kind: 'region', definition: 'UN M49 Sub-Saharan Africa: every African country outside Northern Africa.', members: COUNTRIES.filter((c) => c.region === 'Africa' && c.subregion !== 'Northern Africa').map((c) => c.code) },
  { code: 'oceania', name: 'Oceania', kind: 'region', definition: 'UN M49 Oceania.', members: COUNTRIES.filter((c) => c.region === 'Oceania').map((c) => c.code) },
  { code: 'coe', name: 'Council of Europe', kind: 'organisation', definition: 'The 46 member states of the Council of Europe (author of the Framework Convention on AI).', members: COE, sourceUrl: 'https://www.coe.int/en/web/portal/46-members-states' },
  { code: 'oecd', name: 'OECD', kind: 'organisation', definition: 'The 38 OECD member countries (OECD AI Principles).', members: OECD, sourceUrl: 'https://www.oecd.org/en/about/members-partners.html' },
  { code: 'g7', name: 'G7', kind: 'organisation', definition: 'Canada, France, Germany, Italy, Japan, the United Kingdom and the United States; the EU also takes part (Hiroshima AI Process).', members: ['CA', 'FR', 'DE', 'IT', 'JP', 'GB', 'US'] },
  { code: 'g20', name: 'G20', kind: 'organisation', definition: 'The 19 G20 member countries; the EU and the African Union are also members (recorded under EU and as a regional body).', members: ['AR', 'AU', 'BR', 'CA', 'CN', 'FR', 'DE', 'IN', 'ID', 'IT', 'JP', 'KR', 'MX', 'RU', 'SA', 'ZA', 'TR', 'GB', 'US'] },
  { code: 'asean', name: 'ASEAN', kind: 'organisation', definition: 'Members of the Association of Southeast Asian Nations.', members: ['BN', 'KH', 'ID', 'LA', 'MY', 'MM', 'PH', 'SG', 'TH', 'VN', 'TL'], since: { TL: '2025-10' }, sourceUrl: 'https://asean.org/member-states/' },
  { code: 'african_union', name: 'African Union', kind: 'organisation', definition: 'The African Union\'s member states (all African UN member states).', members: COUNTRIES.filter((c) => c.region === 'Africa').map((c) => c.code), sourceUrl: 'https://au.int/en/member_states/countryprofiles2' },
];
/** The comparison regions offered on the Compare page (not the organisations). */
export const COMPARE_REGIONS = ['eu', 'wider_europe', 'western_balkans', 'north_america', 'latin_america', 'east_asia', 'south_asia', 'southeast_asia', 'central_asia', 'middle_east', 'north_africa', 'sub_saharan_africa', 'oceania'];

// Priority groups (depth and frequency of research, never whether a country exists).
const P1 = [...EU, 'IS', 'LI', 'NO', 'US', 'CA', 'GB', 'CN', 'JP', 'KR', 'IN', 'AU', 'NZ', 'AL', 'BA', 'XK', 'ME', 'MK', 'RS', 'CH', 'EU', 'INT'];
const P2 = ['BR', 'MX', 'AR', 'CL', 'CO', 'PE', 'UY', 'AE', 'SA', 'IL', 'QA', 'TR', 'EG', 'ZA', 'NG', 'KE', 'RW', 'GH', 'MA', 'SG', 'MY', 'ID', 'TH', 'VN', 'PH', 'UA'];

export const slugOf = (name: string) => name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** Regional indicator symbols for a flag; none for EU/INT/XK fallbacks are handled by the client. */
export const flagOf = (code: string) => (/^[A-Z]{2}$/.test(code) && code !== 'EU' ? String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : '');

/** Reference data. Idempotent: run on every start (after migrations). */
export async function seedIntel(db: Db) {
  await db.query(`INSERT INTO countries (code, name, region, subregion, kind) VALUES ('XK', 'Kosovo', 'Europe', 'Southern Europe', 'country') ON CONFLICT (code) DO NOTHING`);
  const all = (await db.query<{ code: string; name: string }>('SELECT code, name FROM countries')).rows;
  for (const c of all) {
    const p = P1.includes(c.code) ? 1 : P2.includes(c.code) ? 2 : 3;
    const slug = c.code === 'EU' ? 'european-union' : c.code === 'INT' ? 'international' : slugOf(c.name);
    await db.query('UPDATE countries SET slug = $2, priority = LEAST(priority, $3) WHERE code = $1 AND (slug IS DISTINCT FROM $2 OR priority > $3)', [c.code, slug, p]);
  }
  const known = new Set(all.map((c) => c.code));
  for (const g of GROUPS) {
    await db.query(`INSERT INTO intel_groups (code, name, kind, definition, source_url) VALUES ($1,$2,$3,$4,$5)
      ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, kind = EXCLUDED.kind, definition = EXCLUDED.definition, source_url = EXCLUDED.source_url`, [g.code, g.name, g.kind, g.definition, g.sourceUrl ?? null]);
    const members = g.members.filter((m) => known.has(m));
    await db.query('DELETE FROM intel_group_members WHERE group_code = $1 AND NOT (country = ANY($2::text[]))', [g.code, members]);
    for (const m of members) await db.query('INSERT INTO intel_group_members (group_code, country, role, since) VALUES ($1,$2,$3,$4) ON CONFLICT (group_code, country) DO NOTHING', [g.code, m, g.roles?.[m] ?? 'member', g.since?.[m] ?? null]);
  }
  for (const [i, [code, name]] of SECTORS.entries()) await db.query('INSERT INTO intel_sectors (code, name, sort) VALUES ($1,$2,$3) ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, sort = EXCLUDED.sort', [code, name, i]);
  for (const [i, [code, name, d]] of THEMES.entries()) await db.query('INSERT INTO intel_themes (code, name, description, sort) VALUES ($1,$2,$3,$4) ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, sort = EXCLUDED.sort', [code, name, d, i]);
}
