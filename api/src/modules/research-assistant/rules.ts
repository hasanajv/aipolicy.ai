// "Ask aipolicy" guided research (docs/RESEARCH-ASSISTANT.md §3): the transparent keyword rules that map what a
// researcher writes to the platform's databases and sectors. No language model is involved. The rules are plain data,
// published as they are by GET /v1/research-assistant/meta, so a reader can see exactly why a database was suggested.
//
// A rule matches when one of its terms occurs in the text as whole words (after folding: lower case, accents removed).
// Topic rules point to databases; sector rules point to the profile sectors of the intelligence layer
// (modules/intelligence/sectors.ts), whose table of correspondences maps each sector to each database's own codes.
// Terms are matching vocabulary, not public wording: the page shows the topic and sector names, the term that matched
// and the database names from ds_datasets.

export interface TopicRule { id: string; terms: string[]; datasets: string[] }
export interface SectorRule { sector: string; terms: string[] }

export const TOPIC_RULES: TopicRule[] = [
  { id: 'incidents', datasets: ['incident-map', 'bias-registry'],
    terms: ['incident', 'incidents', 'harm', 'harms', 'harmed', 'discrimination', 'discriminatory', 'discriminate', 'bias', 'biased', 'biases', 'wrongful', 'scandal', 'error', 'errors', 'unfair'] },
  { id: 'laws', datasets: ['law-and-standards'],
    terms: ['law', 'laws', 'legislation', 'legal', 'regulation', 'regulations', 'regulate', 'regulating', 'act', 'acts', 'bill', 'bills', 'statute', 'decree', 'strategy', 'strategies', 'policy', 'policies', 'guidance', 'guideline', 'guidelines', 'framework', 'frameworks', 'code of practice', 'executive order'] },
  { id: 'institutions', datasets: ['law-and-standards', 'governance-implementation'],
    terms: ['institution', 'institutions', 'authority', 'authorities', 'regulator', 'regulators', 'supervisory', 'agency', 'agencies', 'ministry', 'office'] },
  { id: 'enforcement', datasets: ['enforcement'],
    terms: ['enforcement', 'enforce', 'fine', 'fines', 'fined', 'penalty', 'penalties', 'sanction', 'sanctions', 'court', 'courts', 'lawsuit', 'lawsuits', 'litigation', 'judgment', 'judgement', 'ruling', 'rulings', 'investigation', 'investigations', 'decision', 'decisions'] },
  { id: 'public_sector_systems', datasets: ['algorithm-register'],
    terms: ['algorithm', 'algorithms', 'algorithmic', 'register', 'registers', 'system', 'systems', 'automated', 'automation', 'public sector', 'government', 'governments', 'municipality', 'municipalities', 'public body', 'public bodies', 'chatbot', 'chatbots', 'risk scoring', 'profiling'] },
  { id: 'impact_assessments', datasets: ['impact-assessments'],
    terms: ['impact assessment', 'impact assessments', 'assessment', 'assessments', 'dpia', 'aia', 'fria', 'human rights impact'] },
  { id: 'procurement', datasets: ['procurement'],
    terms: ['procurement', 'procure', 'procured', 'tender', 'tenders', 'contract', 'contracts', 'vendor', 'vendors', 'supplier', 'suppliers', 'purchase', 'purchased', 'award', 'awarded'] },
  { id: 'evaluations', datasets: ['evaluations'],
    terms: ['audit', 'audits', 'audited', 'evaluation', 'evaluations', 'evaluate', 'testing', 'tested', 'benchmark', 'benchmarks', 'fairness', 'accuracy', 'red teaming'] },
  { id: 'accountability', datasets: ['accountability'],
    terms: ['remedy', 'remedies', 'redress', 'appeal', 'appeals', 'complaint', 'complaints', 'ombudsman', 'oversight', 'contest', 'contestation', 'accountability', 'explanation', 'right to explanation'] },
  { id: 'governance', datasets: ['governance-implementation'],
    terms: ['governance', 'implementation', 'implemented', 'capacity', 'indicator', 'indicators', 'transparency'] },
  { id: 'standards', datasets: ['standards-implementation'],
    terms: ['standard', 'standards', 'iso', 'iec', 'ieee', 'cen', 'cenelec', 'certification', 'conformity', 'harmonised standard', 'harmonized standard'] },
  { id: 'bias_reports', datasets: ['bias-registry'],
    terms: ['report', 'reports', 'reported', 'experience', 'experiences', 'affected people', 'testimony'] },
];

export const SECTOR_RULES: SectorRule[] = [
  { sector: 'health', terms: ['health', 'healthcare', 'hospital', 'hospitals', 'medical', 'patient', 'patients', 'clinical'] },
  { sector: 'welfare', terms: ['welfare', 'benefit', 'benefits', 'social security', 'social assistance', 'social protection', 'child care benefit', 'childcare benefit', 'pension', 'pensions'] },
  { sector: 'employment', terms: ['employment', 'hiring', 'recruitment', 'recruiting', 'job', 'jobs', 'worker', 'workers', 'labour', 'labor', 'workplace', 'unemployment'] },
  { sector: 'education', terms: ['education', 'school', 'schools', 'university', 'universities', 'student', 'students', 'exam', 'exams', 'grading'] },
  { sector: 'migration', terms: ['migration', 'migrant', 'migrants', 'asylum', 'border', 'borders', 'visa', 'visas', 'immigration', 'refugee', 'refugees'] },
  { sector: 'policing_justice', terms: ['police', 'policing', 'predictive policing', 'crime', 'criminal', 'justice', 'prison', 'prisons', 'probation', 'recidivism', 'surveillance'] },
  { sector: 'finance', terms: ['finance', 'financial', 'credit', 'loan', 'loans', 'bank', 'banks', 'banking', 'credit scoring'] },
  { sector: 'insurance', terms: ['insurance', 'insurer', 'insurers'] },
  { sector: 'tax', terms: ['tax', 'taxes', 'taxation', 'revenue', 'customs'] },
  { sector: 'housing', terms: ['housing', 'tenant', 'tenants', 'rent', 'rental', 'landlord', 'landlords'] },
  { sector: 'public_administration', terms: ['public administration', 'public services', 'public service', 'civil service'] },
  { sector: 'transport', terms: ['transport', 'traffic', 'mobility', 'vehicle', 'vehicles', 'autonomous vehicles', 'aviation'] },
  { sector: 'defence', terms: ['defence', 'defense', 'military', 'armed forces'] },
  { sector: 'research', terms: ['statistics', 'statistical'] },
  { sector: 'consumer_platforms', terms: ['platform', 'platforms', 'consumer', 'consumers', 'online platform', 'online platforms', 'gig'] },
  { sector: 'media', terms: ['media', 'news', 'journalism', 'disinformation', 'misinformation'] },
  { sector: 'elections', terms: ['election', 'elections', 'electoral', 'democracy', 'voting', 'voters'] },
  { sector: 'data_protection', terms: ['privacy', 'data protection', 'gdpr', 'personal data'] },
  { sector: 'environment_energy', terms: ['energy', 'environment', 'environmental', 'climate'] },
  { sector: 'agriculture', terms: ['agriculture', 'agricultural', 'farming', 'farmers', 'food'] },
  { sector: 'economy', terms: ['economy', 'economic', 'business', 'businesses'] },
  { sector: 'culture', terms: ['culture', 'cultural', 'archives', 'museum', 'museums'] },
];

/** Names of jurisdictions as researchers often write them, besides the names in the countries table. */
export const JURISDICTION_ALIASES: Record<string, string> = {
  uk: 'GB', 'united kingdom': 'GB', britain: 'GB', 'great britain': 'GB', england: 'GB', usa: 'US', 'united states': 'US', america: 'US', 'u s': 'US',
  eu: 'EU', 'european union': 'EU', holland: 'NL', 'the netherlands': 'NL', deutschland: 'DE', 'south korea': 'KR', korea: 'KR', russia: 'RU',
  'czech republic': 'CZ', czechia: 'CZ', 'ivory coast': 'CI', turkey: 'TR', turkiye: 'TR', vietnam: 'VN', 'viet nam': 'VN', iran: 'IR', syria: 'SY', laos: 'LA',
  bolivia: 'BO', venezuela: 'VE', tanzania: 'TZ', moldova: 'MD', 'north korea': 'KP', taiwan: 'TW', 'uae': 'AE', 'united arab emirates': 'AE',
};

/** Words that carry no research meaning on their own and are never used as text-search words. */
export const STOPWORDS = new Set(('a an and are as at be been between both but by can could did do does each for from had has have how i if in into is it its '
  + 'me more most my no not of on or our over per shall should so some such than that the their them then there these they this those to under until up us '
  + 'very was we were what when where whether which while who whom why will with within without would you your ai artificial intelligence data dataset '
  + 'datasets database databases record records study studies research researcher want wants like know find show compare comparison across about around '
  + 'since after before during year years country countries jurisdiction jurisdictions any all other others use used using different between many much '
  + 'also does doing look looking interested interest topic question questions need get trends trend over time number numbers how many which')
  .split(/\s+/));

/** Lower case, accents removed, every run of non-letters/digits a single space: the folding all matching uses. */
export const fold = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Where a (folded) term occurs in the folded text as whole words: the word positions, or null. */
export function findTerm(words: string[], term: string): number[] | null {
  const t = fold(term).split(' ').filter(Boolean);
  if (!t.length) return null;
  for (let i = 0; i + t.length <= words.length; i++) if (t.every((w, k) => words[i + k] === w)) return t.map((_, k) => i + k);
  return null;
}
