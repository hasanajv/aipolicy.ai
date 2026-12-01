// The curated list of published frontier safety framework versions (AI Safety & Alignment observatory; docs/OBSERVATORIES.md
// §25). A person keeps this list. Every entry was checked on 1 Dec 2026 by fetching the developer's OWN document (and, where
// the document does not state its date, the developer's own page that does) through the platform's HTTP client, robots.txt
// honoured: each quote below is the document's text, word for word, compared by the written rule of
// modules/observatories/quoted.ts. Leads to the documents came from METR's public list of frontier safety policies
// (metr.org/fsp) — a lead only, never the source of an item.
//
// Left out on 1 Dec 2026 (the document could not be read or does not state a date; a person may add them):
//   Meta "Advanced AI Scaling Framework Version 2" and "Meta Superintelligence Scaling Framework Version 2.1" (no date in the
//   document; Meta's v1 page answers 404), OpenAI "Frontier Governance Framework" (no date in the document),
//   Cohere "Secure AI Frontier Model Framework V1.0" (no date in the document), xAI "Risk Management Framework (Draft)"
//   (no date in the document), G42 "Frontier Safety Framework" (HTTP 503), Amazon's framework PDF (robots.txt of
//   cdn.amazon.science disallows it: the item is kept from Amazon's own page, with its date, and marked "not read").
//
// Coverage (checked 1 Dec 2026): the developers that agreed to the Frontier AI Safety Commitments and those in METR's public
// list, every version whose document or the developer's own page states a date (Anthropic: every version listed on
// anthropic.com/responsible-scaling-policy). "Latest" and "first" mean latest / first IN THE TRACKER.
//
// The monthly collection reads each document again: an entry is a candidate only when every quote is still there; a
// changed document is noted for a person (a new version is likely), never guessed.
export interface FrameworkVersion {
  key: string; developer: string; country: string | null; name: string; version: string; published_on: string;
  /** The developer's document. */
  url: string;
  /** The developer's page that states the date, where the document itself does not. */
  landing?: string;
  /** Words stating the version and date: on the document, or on `landing` when `dateOn` is 'landing'. */
  date_quote: string; dateOn?: 'document' | 'landing';
  /** The document's words naming the risk domains it covers (the keyword rules read these and the thresholds). */
  domain_quotes: string[];
  /** Threshold excerpts, verbatim. */
  thresholds: string[];
  /** The document could not be read (only `landing` was): why. */
  not_read?: string;
  /** How published_on is known (default: stated in the document, or on the developer's page when dateOn is 'landing').
   *  document_metadata: the PDF's own CreationDate, kept to the month (checked by the collector);
   *  file_name: the date in the developer's file name (checked: the address must contain it). Both need a person. */
  dateBasis?: 'document_metadata' | 'file_name';
  /** document_metadata: the CreationDate prefix the collector expects (YYYYMM); file_name: the text the address carries. */
  dateEvidence?: string;
  checked_on: string;
}

const C = '2026-12-01';
const RSP_PAGE = 'https://www.anthropic.com/responsible-scaling-policy';
const RSP2_DOMAINS = 'This update to our RSP provides specifications for Capabilities Thresholds related to Chemical, Biological, Radiological, and Nuclear (CBRN) weapons and Autonomous AI Research and Development (AI R&D) and identifies the corresponding Required Safeguards.';
const RSP2_CYBER = 'Cyber Operations: The ability to significantly enhance or automate sophisticated destructive cyber attacks, including but not limited to discovering novel zero-day exploit chains, developing complex malware, or orchestrating extensive hard-to-detect network intrusions.';
const RSP2_T = ['CBRN-4: The ability to substantially uplift CBRN development capabilities of moderately resourced state programs (with relevant expert teams), such as by novel weapons design, substantially accelerating existing processes, or dramatic reduction in technical barriers.',
  'AI R&D-4: The ability to fully automate the work of an entry-level, remote-only Researcher at Anthropic.'];
const RSP3_T = ['AI systems with the ability to significantly help individuals or groups with basic technical backgrounds (e.g., undergraduate STEM degrees) create/obtain and deploy chemical and/or biological weapons with serious potential for catastrophic damages.',
  'AI systems with the ability to significantly help threat actors (for example, moderately resourced expert-backed teams) create/obtain and deploy chemical and/or biological weapons with potential for catastrophic damages far beyond those of past catastrophes such as COVID-19.',
  'AI systems that are highly relied on and have extensive access to sensitive assets as well as moderate capacity for autonomous, goal-directed operation and subterfuge—such that it is plausible these AI systems could (if directed toward this goal, either deliberately or inadvertently) carry out sabotage leading to irreversibly and substantially higher odds of a later global catastrophe.',
  'AI systems that can fully automate, or otherwise dramatically accelerate, the work of large, top-tier teams of human researchers in domains where fast progress could cause threats to international security and/or rapid disruptions to the global balance of power—for example, energy, robotics, weapons development and AI itself.'];
const RSP33_NOVEL = 'AI systems that can functionally substitute for the scarce human expertise that is currently the primary barrier to novel development of chemical and biological weapons with potential for catastrophic harm.';
const RSP33_SABOTAGE = 'carry out sabotage leading to irreversibly and substantially higher odds of a later global catastrophe';
const FSF_CBRN = 'CBRN: Risks of models assisting in the development, preparation, and/or execution of a chemical, biological, radiological, or nuclear (“CBRN”) threat.';
const FSF_CYBER = 'Cyber: Risks of models assisting in the development, preparation, and/or execution of a cyber attack.';
const FSF_MANIP = 'Harmful Manipulation: Risks of models with high manipulative capabilities potentially being misused in ways that could reasonably result in large scale harm.';
const MS_CBRN = 'Chemical, biological, radiological, and nuclear (CBRN) weapons. A model’s ability to provide significant capability uplift to an actor seeking to develop and deploy a chemical, biological, radiological, or nuclear weapon.';
const MS_CYBER = 'Offensive cyberoperations. A model’s ability to provide significant capability uplift to an actor seeking to carry out highly disruptive or destructive cyberattacks, including on critical infrastructure.';
const MS_AUTO = 'Advanced autonomy. A model’s ability to complete expert-level tasks autonomously, including AI research and development.';
const MS_T = 'whether the capability poses a low, medium, high, or critical risk to national security or public safety';

export const FRAMEWORKS: FrameworkVersion[] = [
  // Anthropic
  { key: 'anthropic-rsp-1.0', developer: 'Anthropic', country: 'US', name: 'Responsible Scaling Policy', version: 'Version 1.0', published_on: '2023-09-19',
    url: 'https://www-cdn.anthropic.com/1adf000c8f675958c2ee23805d91aaade1cd4613/responsible-scaling-policy.pdf', date_quote: 'Anthropic\'s Responsible Scaling Policy Version 1.0 Effective September 19, 2023',
    domain_quotes: ['there is an increasing risk that they will be used to intentionally cause large-scale harm, for example by helping individuals create CBRN',
      'Autonomy and replication: As AI systems continue to scale, they may become capable of increased autonomy that enables them to proliferate'],
    thresholds: ['ASL-3: A set of dangerous capabilities we think could arise in near-future models, along with the Containment Measures we commit to implement before training such a model, and the Deployment Measures we commit to take before deploying it.'], checked_on: C },
  { key: 'anthropic-rsp-2.0', developer: 'Anthropic', country: 'US', name: 'Responsible Scaling Policy', version: 'Version 2.0', published_on: '2024-10-15',
    url: 'https://assets.claude.com/616dee633636e5bd309cb73aed8622e80fe47839.pdf', landing: RSP_PAGE, dateOn: 'landing', date_quote: 'Version 2.0 (effective October 15, 2024)',
    domain_quotes: [RSP2_DOMAINS], thresholds: ['The ability to significantly help individuals or groups with basic technical backgrounds (e.g., undergraduate STEM degrees) create/obtain and deploy CBRN weapons.'], checked_on: C },
  { key: 'anthropic-rsp-2.1', developer: 'Anthropic', country: 'US', name: 'Responsible Scaling Policy', version: 'Version 2.1', published_on: '2025-03-31',
    url: 'https://www-cdn.anthropic.com/17310f6d70ae5627f55313ed067afc1a762a4068.pdf', date_quote: 'Responsible Scaling Policy Version 2.1 Effective March 31, 2025',
    domain_quotes: [RSP2_DOMAINS, RSP2_CYBER], thresholds: RSP2_T, checked_on: C },
  { key: 'anthropic-rsp-2.2', developer: 'Anthropic', country: 'US', name: 'Responsible Scaling Policy', version: 'Version 2.2', published_on: '2025-05-14',
    url: 'https://www-cdn.anthropic.com/872c653b2d0501d6ab44cf87f43e1dc4853e4d37.pdf', date_quote: 'Responsible Scaling Policy Version 2.2 Effective May 14, 2025',
    domain_quotes: [RSP2_DOMAINS, RSP2_CYBER], thresholds: RSP2_T, checked_on: C },
  { key: 'anthropic-rsp-3.0', developer: 'Anthropic', country: 'US', name: 'Responsible Scaling Policy', version: 'Version 3.0', published_on: '2026-02-24',
    url: 'https://anthropic.com/responsible-scaling-policy/rsp-v3-0', date_quote: 'Responsible Scaling Policy Version 3.0 Effective February 24, 2026',
    domain_quotes: [], thresholds: RSP3_T, checked_on: C },
  { key: 'anthropic-rsp-3.1', developer: 'Anthropic', country: 'US', name: 'Responsible Scaling Policy', version: 'Version 3.1', published_on: '2026-04-02',
    url: 'https://www-cdn.anthropic.com/files/4zrzovbb/website/bf04581e4f329735fd90634f6a1962c13c0bd351.pdf', date_quote: 'Responsible Scaling Policy Version 3.1 Effective April 2, 2026',
    domain_quotes: [], thresholds: RSP3_T, checked_on: C },
  { key: 'anthropic-rsp-3.2', developer: 'Anthropic', country: 'US', name: 'Responsible Scaling Policy', version: 'Version 3.2', published_on: '2026-04-29',
    url: 'https://assets.claude.com/28c6241900d90410628a8a2003a5572faae4365a.pdf', date_quote: 'Responsible Scaling Policy Version 3.2 Effective April 29, 2026', domain_quotes: [], thresholds: RSP3_T, checked_on: C },
  { key: 'anthropic-rsp-3.3', developer: 'Anthropic', country: 'US', name: 'Responsible Scaling Policy', version: 'Version 3.3', published_on: '2026-05-26',
    url: 'https://assets.claude.com/c11e84981d0a7281a1b229f3fa6af0da66eaf43f.pdf', date_quote: 'Responsible Scaling Policy Version 3.3 Effective May 26, 2026', domain_quotes: [RSP33_SABOTAGE], thresholds: [RSP3_T[0]!, RSP33_NOVEL, RSP3_T[3]!], checked_on: C },
  { key: 'anthropic-rsp-3.4', developer: 'Anthropic', country: 'US', name: 'Responsible Scaling Policy', version: 'Version 3.4', published_on: '2026-07-08',
    url: 'https://assets.claude.com/0bacdc8440ea96e62a8766d99ebe1d4eea6d5f3a.pdf', date_quote: 'Responsible Scaling Policy Version 3.4 Effective July 8, 2026', domain_quotes: [RSP33_SABOTAGE], thresholds: [RSP3_T[0]!, RSP33_NOVEL, RSP3_T[3]!.replace('weapons development and AI itself', 'weapons development, and AI itself')], checked_on: C },
  // OpenAI
  { key: 'openai-pf-beta', developer: 'OpenAI', country: 'US', name: 'Preparedness Framework', version: 'Beta', published_on: '2023-12-18',
    url: 'https://cdn.openai.com/openai-preparedness-framework-beta.pdf', date_quote: 'December 18, 2023 Preparedness Framework (Beta)',
    domain_quotes: ['Cybersecurity is focused on risks related to use of the model for cyber-exploitation to disrupt confidentiality, integrity, and/or availability of computer systems.',
      'CBRN is focused on risks related to model-assisted creation of chemical, biological, radiological, and/or nuclear threats.',
      'Persuasion is focused on risks related to convincing people to change their beliefs (or act on) both static and interactive model-generated content.',
      'Model autonomy enables actors to run scaled misuse that can adapt to environmental changes and evade attempts to mitigate or shut down operations.'],
    thresholds: ['Only models with a post-mitigation score of "medium" or below can be deployed, and only models with a post-mitigation score of "high" or below can be developed further (as defined in the Tracked Risk Categories below).'], checked_on: C },
  { key: 'openai-pf-2', developer: 'OpenAI', country: 'US', name: 'Preparedness Framework', version: 'Version 2', published_on: '2025-04-15',
    url: 'https://cdn.openai.com/pdf/18a02b5d-6b67-4cec-ab64-68cdfbddebcd/preparedness-framework-v2.pdf', date_quote: 'Preparedness Framework Version 2. Last updated: 15th April, 2025',
    domain_quotes: ['Biological and Chemical capabilities that, in addition to unlocking discoveries and cures, can also reduce barriers to creating and using biological or chemical weapons.',
      'Cybersecurity capabilities that, in addition to helping protect vulnerable systems, can also create new risks of scaled cyberattacks and vulnerability exploitation.',
      'AI Self-improvement capabilities that, in addition to unlocking helpful capabilities faster, could also create new challenges for human control of AI systems.'],
    thresholds: ['We do not deploy models that reach a High capability threshold until the associated risks that they pose are sufficiently minimized.',
      'If a model under development reaches a Critical capability threshold, we also require safeguards to sufficiently minimize the associated risks during development, irrespective of deployment plans.'], checked_on: C },
  // Google DeepMind
  { key: 'gdm-fsf-1.0', developer: 'Google DeepMind', country: 'GB', name: 'Frontier Safety Framework', version: 'Version 1.0', published_on: '2024-05-17',
    url: 'https://storage.googleapis.com/deepmind-media/DeepMind.com/Blog/introducing-the-frontier-safety-framework/fsf-technical-report.pdf',
    landing: 'https://deepmind.google/discover/blog/introducing-the-frontier-safety-framework/', dateOn: 'landing', date_quote: 'May 17, 2024 Responsibility & Safety Introducing the Frontier Safety Framework',
    domain_quotes: ['CCLs in the domains of Autonomy, Biosecurity, Cybersecurity, and Machine Learning R&D'],
    thresholds: ['Critical Capability Levels describe thresholds at which models may pose heightened risk without additional mitigation.'], checked_on: C },
  { key: 'gdm-fsf-2.0', developer: 'Google DeepMind', country: 'GB', name: 'Frontier Safety Framework', version: 'Version 2.0', published_on: '2025-02-04',
    url: 'https://storage.googleapis.com/deepmind-media/DeepMind.com/Blog/updating-the-frontier-safety-framework/Frontier%20Safety%20Framework%202.0.pdf',
    date_quote: '4th February 2025 Frontier Safety Framework Version 2.0',
    domain_quotes: ['CBRN: Risks of models assisting in the development, preparation, and/or execution of a chemical, biological, radiological, or nuclear (“CBRN”) attack.', FSF_CYBER,
      'Machine Learning R&D: Risks of the misuse of models capable of accelerating the rate of AI progress to potentially destabilizing levels, the result of which could be the unsafe attainment or proliferation of other powerful AI models.',
      'For deceptive alignment risk, the initial approach focuses on detecting when models might develop a baseline instrumental reasoning ability at which they have the potential to undermine human control, assuming no additional mitigations were applied.'],
    thresholds: [], checked_on: C },
  { key: 'gdm-fsf-3.0', developer: 'Google DeepMind', country: 'GB', name: 'Frontier Safety Framework', version: 'Version 3.0', published_on: '2025-09-22',
    url: 'https://storage.googleapis.com/deepmind-media/DeepMind.com/Blog/strengthening-our-frontier-safety-framework/frontier-safety-framework_3.pdf',
    date_quote: 'Frontier Safety Framework Version 3.0 Published: September 22, 2025',
    domain_quotes: [FSF_CBRN, FSF_CYBER, FSF_MANIP, 'We describe three sets of CCLs: misuse CCLs, machine learning R&D CCLs, and misalignment CCLs.'], thresholds: [], checked_on: C },
  { key: 'gdm-fsf-3.1', developer: 'Google DeepMind', country: 'GB', name: 'Frontier Safety Framework', version: 'Version 3.1', published_on: '2026-04-17',
    url: 'https://storage.googleapis.com/deepmind-media/DeepMind.com/Blog/strengthening-our-frontier-safety-framework/frontier-safety-framework_3-1.pdf',
    date_quote: 'Frontier Safety Framework Version 3.1 Published: April 17, 2026',
    domain_quotes: [FSF_CBRN, FSF_CYBER, FSF_MANIP, 'We identify CCLs for two kinds of risks: misuse risk and risks related to machine learning R&D and misalignment.'], thresholds: [], checked_on: C },
  // Microsoft
  { key: 'microsoft-fgf-1', developer: 'Microsoft', country: 'US', name: 'Frontier Governance Framework', version: 'Version 1', published_on: '2025-02',
    url: 'https://cdn-dynmedia-1.microsoft.com/is/content/microsoftcorp/microsoft/final/en-us/microsoft-brand/documents/Microsoft-Frontier-Governance-Framework.pdf',
    date_quote: 'Version 1 (February 2025)', domain_quotes: [MS_CBRN, MS_CYBER, MS_AUTO], thresholds: [MS_T], checked_on: C },
  { key: 'microsoft-fgf-2026-02', developer: 'Microsoft', country: 'US', name: 'Frontier Governance Framework', version: 'February 2026', published_on: '2026-02',
    url: 'https://cdn-dynmedia-1.microsoft.com/is/content/microsoftcorp/microsoft/msc/documents/presentations/CSR/Frontier-Governance-Framework-Feb-2026.pdf',
    date_quote: 'February 2026 Frontier Governance Framework',
    domain_quotes: [MS_CBRN, MS_CYBER, MS_AUTO,
      'Loss of control. A model’s ability to undermine effective human control through adaptive, deceptive, or self-reinforcing mechanisms such that, when deployed, a model can no longer be reliably directed, modified, or shut down.',
      'Harmful manipulation. A model’s ability to strategically distort human behavior or beliefs at scale.'], thresholds: [MS_T], checked_on: C },
  // xAI
  { key: 'xai-rmf-draft-2025-02', developer: 'xAI', country: 'US', name: 'Risk Management Framework (Draft)', version: 'draft', published_on: '2025-02-20',
    url: 'https://data.x.ai/2025.02.20-RMF-Draft.pdf', date_quote: 'xAI Risk Management Framework (Draft)', dateBasis: 'file_name', dateEvidence: '2025.02.20',
    domain_quotes: ['This draft framework addresses two major categories of AI risk—malicious use and loss of control—and outlines the quantitative thresholds, metrics, and procedures that could be used to manage and improve the safety of AI systems.',
      'advanced AI models could lower the barrier to entry for developing chemical, biological, radiological, or nuclear (CBRN) or cyber weapons'], thresholds: [], checked_on: C },
  { key: 'xai-rmf-2025-08-20', developer: 'xAI', country: 'US', name: 'Risk Management Framework', version: 'last updated 20 August 2025', published_on: '2025-08-20',
    url: 'https://data.x.ai/2025-08-20-xai-risk-management-framework.pdf', date_quote: 'xAI Risk Management Framework Last updated: August 20, 2025',
    domain_quotes: ['This RMF discusses two major categories of AI risk—malicious use and loss of control—and outlines the quantitative thresholds, metrics, and procedures that xAI may utilize to manage and improve the safety of its AI models.',
      'For example, an increase in offensive cyber capabilities heightens the risk of a rogue AI but does not significantly change the risk of enabling a bioterrorism attack.'], thresholds: [], checked_on: C },
  { key: 'xai-faif-2025-12-30', developer: 'xAI', country: 'US', name: 'Frontier Artificial Intelligence Framework', version: 'last updated 30 December 2025', published_on: '2025-12-30',
    url: 'https://data.x.ai/2025-12-31-xai-frontier-artificial-intelligence-framework.pdf', date_quote: 'xAI Frontier Artificial Intelligence Framework Last updated: December 30, 2025',
    domain_quotes: ['This FAIF discusses two major categories of AI risk—malicious use and loss of control.',
      'For example, an increase in offensive cyber capabilities heightens the risk of a rogue AI but does not significantly change the risk of enabling a bioterrorism attack.'], thresholds: [], checked_on: C },
  { key: 'xai-faif-2026-06-30', developer: 'xAI', country: 'US', name: 'Frontier Artificial Intelligence Framework', version: 'effective 30 June 2026', published_on: '2026-06-30',
    url: 'https://media.x.ai/v1/website/xai-frontier-artificial-intelligence-framework-30-june-2026-f1f0c916.pdf', date_quote: 'xAI Frontier Artificial Intelligence Framework Effective Date: 30 June 2026',
    domain_quotes: ['our assessment of risk of malicious use includes risks of models assisting in the development, preparation, and/or execution of a chemical, biological, radiological, or nuclear threat (“CBRN Risks”) and risks of models being used by malicious actors in the development, preparation, and/or execution of cyberattacks',
      'Our assessment of risk of loss of control includes risks from humans losing the ability to reliably direct, modify, or shut down a model (“Loss of Control Risks”).'], thresholds: [], checked_on: C },
  // NVIDIA
  // The document states only "Applicable from August 2025" (applicability, not publication); its own PDF metadata gives
  // CreationDate 2025-02-11 (UTC−8): published_on is kept to the month, February 2025, from the metadata (a person checks).
  { key: 'nvidia-frontier-risk-2025-08', developer: 'NVIDIA', country: 'US', name: 'Frontier AI Risk Assessment', version: 'applicable from August 2025', published_on: '2025-02',
    url: 'https://images.nvidia.com/content/pdf/NVIDIA-Frontier-AI-Risk-Assessment.pdf', date_quote: 'Applicable from August 2025', dateBasis: 'document_metadata', dateEvidence: '202502',
    domain_quotes: ['Cyber offence e.g. risks from using AI for discovering or exploiting system vulnerabilities.', 'AI enabling the development and use of weapons of mass destruction.',
      'Persuasion and manipulation e.g. influence operations, disinformation, and erosion of democratic values through AI-driven content.'], thresholds: [], checked_on: C },
  // NAVER
  { key: 'naver-asf-2024', developer: 'NAVER', country: 'KR', name: 'AI Safety Framework (ASF)', version: 'ASF', published_on: '2024-08-07',
    url: 'https://clova.ai/en/tech-blog/en-navers-ai-safety-framework-asf', date_quote: 'Aug 7, 2024 NAVER’s AI Safety Framework (ASF)',
    domain_quotes: ['The potential harms of AI that many people voice concern over broadly fall into one of two categories: “loss of control” and “misuse” risks.'], thresholds: [], checked_on: C },
  { key: 'naver-asf-2.0', developer: 'NAVER', country: 'KR', name: 'AI Safety Framework', version: '2.0', published_on: '2026-07-07',
    url: 'https://static-homepage.pstatic.net/cdn-static/naver/download/NAVER_AI.Safety.Framework.2.0.pdf', date_quote: 'AI Safety Framework 2.0 Initial Publication Date: July 7, 2026',
    domain_quotes: [], thresholds: [], checked_on: C },
  // Magic
  { key: 'magic-agi-readiness-1.0', developer: 'Magic', country: 'US', name: 'AGI Readiness Policy', version: 'Version 1.0', published_on: '2024-07-02',
    url: 'https://magic.dev/agi-readiness-policy', date_quote: 'AGI Readiness Policy Version 1.0 — July 2, 2024',
    domain_quotes: ['Our current understanding suggests at least four threat models of concern as our AI systems become more capable: Cyberoffense, AI R&D, Autonomous Replication and Adaptation (ARA), and potentially Biological Weapons Assistance.'],
    thresholds: [], checked_on: C },
  // Amazon: the document's host disallows robots; the developer's page states the dates
  { key: 'amazon-fmsf-2025-02-09', developer: 'Amazon', country: 'US', name: 'Frontier Model Safety Framework', version: 'as published', published_on: '2025-02-09',
    url: 'https://www.amazon.science/publications/amazons-frontier-model-safety-framework', landing: 'https://www.amazon.science/publications/amazons-frontier-model-safety-framework', dateOn: 'landing',
    date_quote: 'This report was published on February 9, 2025, and updated September 17, 2026.', domain_quotes: [], thresholds: [],
    not_read: 'The framework\'s PDF (cdn.amazon.science) is disallowed by its robots.txt; only Amazon\'s page was read.', checked_on: C },
  { key: 'amazon-fmsf-2026-09-17', developer: 'Amazon', country: 'US', name: 'Frontier Model Safety Framework', version: 'update', published_on: '2026-09-17',
    url: 'https://www.amazon.science/publications/amazons-frontier-model-safety-framework', landing: 'https://www.amazon.science/publications/amazons-frontier-model-safety-framework', dateOn: 'landing',
    date_quote: 'This report was published on February 9, 2025, and updated September 17, 2026.', domain_quotes: [], thresholds: [],
    not_read: 'The framework\'s PDF (cdn.amazon.science) is disallowed by its robots.txt; only Amazon\'s page was read.', checked_on: C },
];

/** The risk-domain codebook (DRAFT labels and definitions). */
export const RISK_DOMAINS = {
  cbrn: { label: 'CBRN weapons', definition: 'Uplift towards chemical, biological, radiological or nuclear weapons.' },
  cyber: { label: 'Cyber offence', definition: 'Uplift towards cyberattacks or the exploitation of vulnerabilities.' },
  autonomy: { label: 'Autonomy & replication', definition: 'Autonomous operation, self-replication or adaptation of a model.' },
  ai_rnd: { label: 'AI R&D', definition: 'Automation or acceleration of AI research and development, including self-improvement.' },
  loss_of_control: { label: 'Loss of control', definition: 'Undermining human control, misalignment, deceptive alignment or sabotage.' },
  manipulation: { label: 'Persuasion & manipulation', definition: 'Persuasion or harmful manipulation of people at scale.' },
  other: { label: 'Other' },
} as const;

/** Written keyword rules: a domain is coded when the document's quoted words match its rule (whole words, any case). */
export const DOMAIN_RULES: Record<Exclude<keyof typeof RISK_DOMAINS, 'other'>, RegExp> = {
  cbrn: /\bCBRN\b|\bchemical\b|\bbiolog\w*|\bbiosecurity\b|\bbioterror\w*|\bradiolog\w*|\bnuclear\b|weapons of mass destruction/i,
  cyber: /\bcyber\w*/i,
  autonomy: /\bautonomy\b|\breplicat\w*/i,
  ai_rnd: /\bAI R&D\b|\bML R&D\b|machine learning R&D|research and development|self-improvement|automate[^.]{0,120}\bresearchers?\b/i,
  loss_of_control: /loss of control|human control|misalign\w*|deceptive alignment|\bsabotage\b/i,
  manipulation: /\bpersuasi\w*|\bmanipulat\w*/i,
};
export const domainsOf = (texts: string[]) => (Object.keys(DOMAIN_RULES) as (keyof typeof DOMAIN_RULES)[]).filter((k) => texts.some((t) => DOMAIN_RULES[k].test(t)));
