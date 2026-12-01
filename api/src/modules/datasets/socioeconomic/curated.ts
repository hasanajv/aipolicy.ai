// The curated lists of the AI Socioeconomic Impact Observatory (docs/OBSERVATORIES.md §30). A person keeps them. Compiled on
// 1 December 2026 from the sources themselves (OpenAlex records, the Pew Research Center topline and report, Eurostat's
// API); the monthly collector reads every source again and proposes an entry only from what it reads that day. Nothing
// is written from memory; no AI.

export const CURATED_AS_OF = '2026-12-01';

/** Key empirical studies (evidence tracker). The publication is read from OpenAlex and held as a Research Publications
 *  record (created through that record type's own path when it is not there yet: never duplicated). `quote`: a sentence of
 *  the abstract, used only when the abstract's licence allows reuse and the sentence is in the abstract OpenAlex serves;
 *  otherwise `outcome`, our neutral description of what the study measures (never its result). Countries only where the
 *  abstract states them (a person adds the others from the paper). */
export interface CuratedStudy {
  /** The FIRST public release (working paper, preprint), checked on 1 Dec 2026 at its address: NBER and arXiv pages, ILO's page,
   *  or Crossref's registration date of the SSRN or Federal Reserve DOI (api.crossref.org, "created"). Absent = none verified. */
  first?: { on: string; url?: string; basis: string };
  /** Something a person must confirm before publication (shown in the review note). */
  flag?: string;
  openalex: string; method: 'rct' | 'quasi_experiment' | 'survey' | 'administrative_data' | 'modelling'; outcomes: string[]; countries: string[]; sectors: string[];
  sample?: string; quote?: string; outcome: string;
}
export const STUDIES: CuratedStudy[] = [
  { openalex: 'W4407142724', first: { on: '2023-04', url: 'https://www.nber.org/papers/w31161', basis: 'NBER Working Paper 31161, issue date April 2023' },
    method: 'quasi_experiment', outcomes: ['productivity'], countries: [], sectors: ['Customer support'], sample: '5,172 customer-support agents',
    outcome: 'Measures worker productivity (issues resolved per hour), output quality, worker learning and customer behaviour after the staggered introduction of a generative AI conversational assistant.' },
  { openalex: 'W4384154918', first: { on: '2023-03-06', url: 'https://doi.org/10.2139/ssrn.4375283', basis: 'SSRN working paper; DOI registered 6 March 2023 (Crossref)' },
    method: 'rct', outcomes: ['productivity', 'inequality'], countries: [], sectors: ['Professional writing tasks'], sample: '453 college-educated professionals',
    outcome: 'Measures time taken, output quality and the difference between workers on occupation-specific writing tasks, with half of the participants randomly exposed to ChatGPT.' },
  { openalex: 'W4320854981', first: { on: '2023-02-13', url: 'https://arxiv.org/abs/2302.06590', basis: 'arXiv preprint, submitted 13 February 2023' },
    method: 'rct', outcomes: ['productivity'], countries: [], sectors: ['Software development'], sample: 'Recruited software developers',
    outcome: 'Measures the time software developers take to complete a programming task with and without an AI pair programmer (GitHub Copilot).' },
  { openalex: 'W7135096569', first: { on: '2023-09-18', url: 'https://doi.org/10.2139/ssrn.4573321', basis: 'SSRN working paper; DOI registered 18 September 2023 (Crossref)' },
    method: 'rct', outcomes: ['productivity'], countries: [], sectors: ['Management consulting'], sample: '758 knowledge workers',
    outcome: 'Measures task completion, speed and quality of consultants\' work on realistic tasks inside and outside the capabilities of GPT-4, with access to AI randomly assigned.' },
  { openalex: 'W7131867455', first: { on: '2024-09-05', url: 'https://doi.org/10.2139/ssrn.4945566', basis: 'SSRN working paper; DOI registered 5 September 2024 (Crossref)' },
    method: 'rct', outcomes: ['productivity'], countries: [], sectors: ['Software development'], sample: '4,867 developers',
    outcome: 'Measures the number of completed tasks of software developers randomly given access to an AI coding assistant in three company field experiments.' },
  { openalex: 'W4390050383', first: { on: '2023-12-21', url: 'https://doi.org/10.31219/osf.io/hdjpk_v2', basis: 'OSF preprint, 21 December 2023 (the record itself)' },
    method: 'rct', outcomes: ['productivity', 'inequality'], countries: ['KE'], sectors: ['Small businesses'], sample: 'Kenyan entrepreneurs',
    outcome: 'Measures small-business revenues and profits of entrepreneurs randomly given access to a GPT-4 business assistant, by their performance before the trial.' },
  { openalex: 'W4411016119', first: { on: '2025-04-17', url: 'https://doi.org/10.2139/ssrn.5219933', basis: 'SSRN working paper "Large Language Models, Small Labor Market Effects"; DOI registered 17 April 2025 (Crossref); NBER Working Paper 33777 followed in May 2025' },
    flag: 'The first release has an earlier title ("Large Language Models, Small Labor Market Effects", SSRN 5219933): confirm it is the same study.',
    method: 'quasi_experiment', outcomes: ['employment', 'wages'], countries: ['DK'], sectors: ['Occupations exposed to AI chatbots'], sample: 'Adoption surveys linked to administrative labour-market records',
    outcome: 'Measures earnings, recorded hours, tasks and occupational transitions of workers and workplaces after the launch of AI chatbots, using difference-in-differences on administrative records.' },
  { openalex: 'W4402758071', first: { on: '2023-08-01', url: 'https://doi.org/10.2139/ssrn.4527336', basis: 'SSRN working paper; DOI registered 1 August 2023 (Crossref)' },
    method: 'quasi_experiment', outcomes: ['employment', 'wages'], countries: [], sectors: ['Online freelancing'], sample: 'Freelancers on a large online platform',
    outcome: 'Measures employment and earnings of freelancers in occupations more and less affected by the release of generative AI models.' },
  { openalex: 'W4405896613', method: 'survey', outcomes: ['inequality', 'wages'], countries: ['DK'], sectors: ['11 occupations exposed to AI'], sample: '18,000 workers from 11 exposed occupations',
    quote: 'Women are 16 percentage points less likely to have used the tool for work.',
    outcome: 'Measures who adopts ChatGPT at work (by gender, age, experience and earnings) from a survey linked to register data.' },
  { openalex: 'W4402736895', first: { on: '2024-09', url: 'https://www.nber.org/papers/w32966', basis: 'NBER Working Paper 32966, issue date September 2024 (also Federal Reserve Bank of St. Louis Working Paper 2024-027, DOI registered 22 September 2024)' },
    method: 'survey', outcomes: ['productivity'], countries: ['US'], sectors: ['Work and home use'], sample: 'Nationally representative U.S. surveys',
    outcome: 'Measures the share of people and workers using generative AI and the share of work hours it assists, from nationally representative surveys.' },
  { openalex: 'W4411627694', first: { on: '2024-07-18', url: 'https://doi.org/10.2139/ssrn.4895486', basis: 'SSRN working paper "Generative AI Can Harm Learning", registered 18 July 2024 (independent fact-check, 1 Dec 2026)' },
    method: 'rct', outcomes: ['education'], countries: [], sectors: ['Secondary education (mathematics)'], sample: 'Nearly a thousand high school math students',
    outcome: 'Measures students\' grades while using two kinds of GPT-4 tutors and after access is removed, in a field experiment.' },
  { openalex: 'W4411505840', first: { on: '2024-05-14', url: 'https://doi.org/10.21203/rs.3.rs-4243877/v1', basis: 'Research Square preprint, 14 May 2024 (independent fact-check, 1 Dec 2026)' },
    method: 'rct', outcomes: ['education'], countries: [], sectors: ['Higher education'], sample: 'College students',
    outcome: 'Measures college students\' learning, time spent and engagement with an AI tutor compared with an in-class active-learning lesson.' },
  { openalex: 'W4410575792', first: { on: '2025-05-20', url: 'https://doi.org/10.1596/1813-9450-11125', basis: 'World Bank Policy Research Working Paper 11125, 20 May 2025 (the record itself)' },
    method: 'rct', outcomes: ['education'], countries: ['NG'], sectors: ['Secondary education (English)'], sample: 'First-year senior secondary students',
    quote: 'The intervention demonstrated a significant improvement of 0.31 standard deviation on an assessment that included English topics aligned with the Nigerian curriculum, knowledge of artificial intelligence and digital skills.',
    outcome: 'Measures learning outcomes in English, AI knowledge and digital skills of secondary students tutored with a large language model over six weeks.' },
  { openalex: 'W4399848789', first: { on: '2023-03-17', url: 'https://arxiv.org/abs/2303.10130', basis: 'arXiv preprint "GPTs are GPTs: An Early Look at the Labor Market Impact Potential of Large Language Models", submitted 17 March 2023' },
    method: 'modelling', outcomes: ['employment'], countries: [], sectors: ['All occupations'],
    outcome: 'Estimates how exposed occupational tasks are to large language models (labour-market impact potential).' },
  { openalex: 'W4401405116', first: { on: '2024-05', url: 'https://www.nber.org/papers/w32487', basis: 'NBER Working Paper 32487, issue date May 2024' },
    method: 'modelling', outcomes: ['productivity', 'wages', 'inequality'], countries: [], sectors: ['Whole economy'],
    outcome: 'Estimates the effects of AI on total factor productivity, GDP, wages and inequality with a task-based macroeconomic model.' },
  { openalex: 'W4386170955', first: { on: '2023-08-21', url: 'https://www.ilo.org/publications/generative-ai-and-jobs-global-analysis-potential-effects-job-quantity-and', basis: 'ILO Working Paper 96, 21 August 2023 (ILO page)' },
    method: 'modelling', outcomes: ['employment', 'inequality'], countries: ['XX'], sectors: ['All occupations'],
    quote: 'It predicts that the overwhelming effect of the technology will be to augment occupations, rather than to automate them.',
    outcome: 'Estimates the global exposure of occupations to generative AI and its distribution by country income group and gender.' },
];

/** Survey toplines read by the collector (public-opinion tracker). Each question's table is read from the published PDF:
 *  the country labels and the rows of values in the order the topline prints them, paired one to one. Results are kept
 *  only for the answer columns listed. */
export interface CuratedSurvey {
  key: string; survey: string; organisation: string; url: string; report_url: string; published_on: string;
  /** Statements of the report that give the fieldwork and samples (checked word for word on report_url). */
  fieldwork: { quote: string; start: string; end: string; sample: string; countries: 'US' | 'others' }[];
  questions: { key: string; anchor: string; wording: string; columns: string[]; keep: string[] }[];
}
export const SURVEYS: CuratedSurvey[] = [
  { key: 'pew-gas-2025-ai', survey: 'Pew Research Center, Spring 2025 Global Attitudes Survey', organisation: 'Pew Research Center',
    url: 'https://www.pewresearch.org/wp-content/uploads/sites/20/2025/10/pg_2025.10.15_ai_topline.pdf', report_url: 'https://www.pewresearch.org/global/2025/10/15/how-people-around-the-world-view-ai/',
    published_on: '2025-10-15',
    fieldwork: [
      { quote: '28,333 adults conducted from Jan. 8 to April 26, 2025', start: '2025-01-08', end: '2025-04-26', sample: '28,333 adults in 24 countries (national samples)', countries: 'others' },
      { quote: '5,023 adults from June 9 to 15, 2025', start: '2025-06-09', end: '2025-06-15', sample: '5,023 U.S. adults (American Trends Panel)', countries: 'US' },
    ],
    questions: [
      { key: 'pew25-heard-ai', anchor: 'Have you heard or read a lot, a little, or nothing at all about artificial intelligence?',
        wording: 'Artificial intelligence, also known as AI, is designed to learn tasks that humans typically do, for instance recognizing speech or pictures. Have you heard or read a lot, a little, or nothing at all about artificial intelligence?',
        columns: ['A lot', 'A little', 'Nothing at all', 'DK/Refused', 'Total'], keep: ['A lot'] },
      { key: 'pew25-feel-ai', anchor: 'Overall, how would you say the increased use of artificial intelligence in daily life makes you feel?',
        wording: 'Overall, how would you say the increased use of artificial intelligence in daily life makes you feel?',
        columns: ['More excited than concerned', 'More concerned than excited', 'Equally concerned and excited', 'DK/Refused', 'Total'], keep: ['More concerned than excited', 'More excited than concerned'] },
    ] },
];
/** The topline's country labels → ISO 3166-1 codes. */
export const PEW_COUNTRIES: Record<string, string> = {
  'U.S.': 'US', Canada: 'CA', France: 'FR', Germany: 'DE', Greece: 'GR', Hungary: 'HU', Italy: 'IT', Netherlands: 'NL', Poland: 'PL', Spain: 'ES', Sweden: 'SE', UK: 'GB',
  Australia: 'AU', India: 'IN', Indonesia: 'ID', Japan: 'JP', 'South Korea': 'KR', Israel: 'IL', Turkey: 'TR', Kenya: 'KE', Nigeria: 'NG', 'South Africa': 'ZA',
  Argentina: 'AR', Brazil: 'BR', Mexico: 'MX',
};

/** The official series read from Eurostat's API (indicators tracker). Every geography the producer publishes is kept
 *  except the euro-area aggregates (the EU-27 aggregate is kept). */
export interface StatSeries { key: string; dataset: string; filters: Record<string, string>; label: string }
export const EUROSTAT_SERIES: StatSeries[] = [
  { key: 'enterprises-ai', dataset: 'isoc_eb_ai', filters: { indic_is: 'E_AI_TANY', size_emp: 'GE10', unit: 'PC_ENT', nace_r2: 'C10-S951_X_K' }, label: 'Enterprises using AI (10 or more persons employed)' },
  { key: 'individuals-genai', dataset: 'isoc_ai_iaiu', filters: { indic_is: 'I_IUAI', ind_type: 'IND_TOTAL', unit: 'PC_IND' }, label: 'Individuals who used generative AI tools in the last 3 months' },
  { key: 'individuals-genai-work', dataset: 'isoc_ai_iaiu', filters: { indic_is: 'I_IUAIWP', ind_type: 'IND_TOTAL', unit: 'PC_IND' }, label: 'Individuals who used generative AI tools for work' },
];
