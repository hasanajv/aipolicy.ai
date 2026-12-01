// The curated list of public safety-commitment instruments (AI Safety & Alignment observatory; docs/OBSERVATORIES.md §25).
// A person keeps this list. Each instrument's official page was read on 1 Dec 2026 through the platform's HTTP client
// (robots.txt honoured); every quote below is that page's text, word for word (comparison rule: modules/observatories/
// quoted.ts). The monthly collection reads each page again: a promise becomes a candidate for a developer only when the
// promise's words are still on the page AND the developer's name is still inside the page's list of signatories (between
// the list's own opening and closing words). A page that changed is noted for a person, never guessed.
//
// INCLUSION (written, owner rule "no garbage"): one item per developer and instrument for the promise below.
//   * Frontier AI Safety Commitments (Seoul, 2024): every organisation the page lists. The promise is the one with a date
//     and a public deliverable: "publishing a safety framework focused on severe risks by the upcoming AI Summit in France".
//   * US voluntary commitments (2023): every company the two fact sheets name; the promise is the first of the commitments
//     (security testing before release). Delivery is left for a person to assess (no dated public deliverable).
//   * EU General-Purpose AI Code of Practice (2025): a signatory is included only when it is also named by another
//     instrument of this list or has a framework in the Safety frameworks tracker (relevance threshold: a developer of
//     frontier models by our written lists). The other signatories are counted in the note of each run, not queued.
// Delivery (Seoul only) is proposed by a written rule over the Safety frameworks tracker (collect.ts); a person decides.
export interface Instrument {
  key: 'seoul_frontier_2024' | 'us_voluntary_2023_07' | 'us_voluntary_2023_09' | 'eu_gpai_code_2025';
  code: 'seoul_frontier_2024' | 'us_voluntary_2023' | 'eu_gpai_code_2025';
  title: string; publisher: string; url: string;
  promise_quote: string; promise_label: string;
  /** The words that open the list of signatories, and the words that end it (the developer's name must be between them). */
  list_start: string; list_end: string;
  /** The words naming the developers (shown as "named by the source"). */
  named_quote: string;
  signatories: { name: string; named_quote?: string; made_on?: string; made_quote?: string; made_url?: string }[];
  made_on: string; made_quote: string; made_url: string;
  /** What made_on is (never a signature date unless the source says so). */
  made_on_basis: string;
  /** Shown when the source gives no signature date per developer. */
  signed_note?: string;
  due_on?: string; due_quote?: string; due_url?: string;
  /** EU code: include only developers also named elsewhere (see INCLUSION). */
  relevance?: 'listed_elsewhere';
  checked_on: string;
}

const SEOUL_PAGE = 'https://www.gov.uk/government/publications/frontier-ai-safety-commitments-ai-seoul-summit-2024/frontier-ai-safety-commitments-ai-seoul-summit-2024';
const SEOUL_PUB = 'https://www.gov.uk/government/publications/frontier-ai-safety-commitments-ai-seoul-summit-2024';
const PARIS = 'https://www.elysee.fr/en/emmanuel-macron/2025/02/11/statement-on-inclusive-and-sustainable-artificial-intelligence-for-people-and-the-planet';
const ADDED = { made_on: '2025-02-07', made_quote: '7 February 2025 Additional organisations added to the existing list who have agreed to the Frontier AI Safety Commitments.', made_url: SEOUL_PUB };
const WH_TEST = 'The companies commit to internal and external security testing of their AI systems before their release.';

export const INSTRUMENTS: Instrument[] = [
  { key: 'seoul_frontier_2024', code: 'seoul_frontier_2024', title: 'Frontier AI Safety Commitments, AI Seoul Summit 2024', publisher: 'UK Department for Science, Innovation and Technology', url: SEOUL_PAGE,
    promise_quote: 'to demonstrate how they have achieved this by publishing a safety framework focused on severe risks by the upcoming AI Summit in France',
    promise_label: 'Publish a safety framework focused on severe risks by the AI Summit in France',
    list_start: 'The UK and Republic of Korea governments announced that the following organisations have agreed to the Frontier AI Safety Commitments:',
    list_end: 'The above organisations, in furtherance of safe and trustworthy AI',
    named_quote: 'The UK and Republic of Korea governments announced that the following organisations have agreed to the Frontier AI Safety Commitments:',
    made_on: '2024-05-21', made_quote: 'Published: 21 May 2024', made_url: SEOUL_PUB, made_on_basis: 'the date the UK government published the list of organisations (added organisations: the date they were added)',
    due_on: '2025-02-10', due_quote: 'gathered in Paris on 10 and 11 February 2025 to hold the AI Action Summit', due_url: PARIS,
    signatories: [...['Amazon', 'Anthropic', 'Cohere', 'Google', 'G42', 'IBM', 'Inflection AI', 'Meta', 'Microsoft', 'Mistral AI', 'Naver', 'OpenAI', 'Samsung Electronics', 'Technology Innovation Institute', 'xAI', 'Zhipu.ai'].map((name) => ({ name })),
      ...['Magic', 'Minimax', '01.ai', 'NVIDIA'].map((name) => ({ name, named_quote: 'The following organisations have been added to the existing list:', ...ADDED }))],
    checked_on: '2026-12-01' },
  { key: 'us_voluntary_2023_07', code: 'us_voluntary_2023', title: 'Voluntary commitments of leading AI companies (White House, July 2023)', publisher: 'The White House (archived site)',
    url: 'https://bidenwhitehouse.archives.gov/briefing-room/statements-releases/2023/07/21/fact-sheet-biden-harris-administration-secures-voluntary-commitments-from-leading-artificial-intelligence-companies-to-manage-the-risks-posed-by-ai/',
    promise_quote: WH_TEST, promise_label: 'Internal and external security testing of AI systems before release',
    list_start: 'President Biden is convening seven leading AI companies at the White House today', list_end: 'to announce that the Biden-Harris Administration has secured voluntary commitments',
    named_quote: 'As part of this commitment, President Biden is convening seven leading AI companies at the White House today – Amazon, Anthropic, Google, Inflection, Meta, Microsoft, and OpenAI – to announce that the Biden-Harris Administration has secured voluntary commitments from these companies to help move toward safe, secure, and transparent development of AI technology.',
    made_on: '2023-07-21', made_quote: 'July 21, 2023 FACT SHEET', made_url: 'https://bidenwhitehouse.archives.gov/briefing-room/statements-releases/2023/07/21/fact-sheet-biden-harris-administration-secures-voluntary-commitments-from-leading-artificial-intelligence-companies-to-manage-the-risks-posed-by-ai/', made_on_basis: 'the date of the White House fact sheet announcing the commitments',
    signatories: ['Amazon', 'Anthropic', 'Google', 'Inflection', 'Meta', 'Microsoft', 'OpenAI'].map((name) => ({ name })), checked_on: '2026-12-01' },
  { key: 'us_voluntary_2023_09', code: 'us_voluntary_2023', title: 'Voluntary commitments of eight additional AI companies (White House, September 2023)', publisher: 'The White House (archived site)',
    url: 'https://bidenwhitehouse.archives.gov/briefing-room/statements-releases/2023/09/12/fact-sheet-biden-harris-administration-secures-voluntary-commitments-from-eight-additional-artificial-intelligence-companies-to-manage-the-risks-posed-by-ai/',
    promise_quote: WH_TEST, promise_label: 'Internal and external security testing of AI systems before release',
    list_start: 'a second round of voluntary commitments from eight companies', list_end: 'that will help drive safe, secure, and trustworthy development of AI technology',
    named_quote: 'the Administration has secured a second round of voluntary commitments from eight companies—Adobe, Cohere, IBM, Nvidia, Palantir, Salesforce, Scale AI, and Stability—that will help drive safe, secure, and trustworthy development of AI technology.',
    made_on: '2023-09-12', made_quote: 'September 12, 2023 FACT SHEET', made_url: 'https://bidenwhitehouse.archives.gov/briefing-room/statements-releases/2023/09/12/fact-sheet-biden-harris-administration-secures-voluntary-commitments-from-eight-additional-artificial-intelligence-companies-to-manage-the-risks-posed-by-ai/', made_on_basis: 'the date of the White House fact sheet announcing the commitments',
    signatories: ['Adobe', 'Cohere', 'IBM', 'Nvidia', 'Palantir', 'Salesforce', 'Scale AI', 'Stability'].map((name) => ({ name })), checked_on: '2026-12-01' },
  { key: 'eu_gpai_code_2025', code: 'eu_gpai_code_2025', title: 'General-Purpose AI Code of Practice (EU)', publisher: 'European Commission', url: 'https://digital-strategy.ec.europa.eu/en/policies/contents-code-gpai',
    promise_quote: 'AI model providers who voluntarily sign it can show they comply with the AI Act by adhering to the code.',
    promise_label: 'Sign and adhere to the General-Purpose AI Code of Practice',
    list_start: 'we are making sure to continuously update the list as signatures are confirmed.', list_end: 'signed up to the Safety and Security Chapter',
    named_quote: 'Signatories of the code of practice Some signatories may not appear immediately, but we are making sure to continuously update the list as signatures are confirmed.',
    made_on: '2025-07-10', made_quote: 'The code was published on July 10, 2025', made_url: 'https://digital-strategy.ec.europa.eu/en/policies/contents-code-gpai',
    made_on_basis: 'the date the Code was published — not the date this developer signed', signed_note: 'Signature date: not stated by the Commission',
    relevance: 'listed_elsewhere',
    signatories: [...['Amazon', 'Anthropic', 'Cohere', 'Google', 'IBM', 'Microsoft', 'Mistral AI', 'OpenAI'].map((name) => ({ name })),
      { name: 'xAI', named_quote: 'In addition, xAI signed up to the Safety and Security Chapter; this means that it will have to demonstrate compliance with the AI Act’s obligations concerning transparency and copyright via alternative adequate means.' }],
    checked_on: '2026-12-01' },
];

/** The same developer under the names different instruments use (written list; lower case). */
export const DEVELOPER_ALIASES: Record<string, string> = {
  'google': 'Google', 'google deepmind': 'Google', 'nvidia': 'NVIDIA', 'naver': 'NAVER', 'inflection': 'Inflection AI', 'inflection ai': 'Inflection AI',
  'mistral ai': 'Mistral AI', 'amazon': 'Amazon', 'zhipu.ai': 'Zhipu AI', 'stability': 'Stability AI',
};
export const canonicalDeveloper = (name: string) => DEVELOPER_ALIASES[name.trim().toLowerCase()] ?? name.trim();
