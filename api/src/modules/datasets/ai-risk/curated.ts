// The curated lists of the AI Risk Intelligence Observatory (docs/OBSERVATORIES.md §29). A person keeps these lists. Every
// entry was compiled on 1 December 2026 by reading its OFFICIAL source (robots.txt allows each page): the `quote` is the
// source's own words exactly as published. The monthly collector (collect.ts) fetches every source again, extracts its
// text with the platform's document extraction and proposes an entry only while the quote is still there
// (modules/observatory/quote-check.ts); otherwise it notes that the source changed and a person looks. Nothing is written
// from memory, nothing is paraphrased, no AI.
//
// Evidence levels (the written rule; the approving person decides):
//   documented_events — the source says the harm or misuse has occurred; potential_risk — it can or could occur (capability,
//   tests, laboratory evidence), no real-world occurrence reported; speculative_scenario — a hypothesised scenario, or the
//   source says experts disagree whether it is possible.
//
// Upkeep: a person adds an assessment and its statements when a new official assessment is published (expected: about one
// a month or fewer); the list is point-in-time as of `CURATED_AS_OF` and the admin marks it stale after 120 days without
// a new entry (registry.ts upkeep.pointInTime).

export const CURATED_AS_OF = '2026-12-01';

export interface CuratedAssessment {
  key: string; title: string; issuer: string; issuer_type: 'national_government' | 'government_agency' | 'international_body' | 'intergovernmental_report';
  document_type: 'risk_assessment' | 'national_risk_register' | 'threat_assessment' | 'scientific_report' | 'risk_framework' | 'declaration';
  published_on: string; country: string; url: string; publisher: string; quote: string; licence?: string;
  /** How the date is known when it is not the document's own date (e.g. "page date modified"). */
  date_basis?: string;
  /** Something a person must confirm before publication (shown in the review note). */
  flag?: string;
}
export interface CuratedStatement {
  key: string; category: string; role: 'definition' | 'assessment'; level?: 'documented_events' | 'potential_risk' | 'speculative_scenario';
  /** the assessment this statement comes from (its key above), or the source fields for a definition taken elsewhere */
  assessment?: string; url: string; source_title: string; publisher: string; date: string; locator?: string; licence?: string; quote: string;
  /** Something a person must confirm before publication (shown in the review note). */
  flag?: string;
}

const IASR26 = 'https://internationalaisafetyreport.org/publication/international-ai-safety-report-2026';
const IASR25 = 'https://internationalaisafetyreport.org/publication/international-ai-safety-report-2025';
const IASRK1 = 'https://internationalaisafetyreport.org/publication/first-key-update-capabilities-and-risk-implications';
const NIST600 = 'https://nvlpubs.nist.gov/nistpubs/ai/NIST.AI.600-1.pdf';
const UKFRONTIER = 'https://www.gov.uk/government/publications/frontier-ai-capabilities-and-risks-discussion-paper/frontier-ai-capabilities-and-risks-discussion-paper';
const NCSC24 = 'https://www.ncsc.gov.uk/report/impact-of-ai-on-cyber-threat';
const NCSC25 = 'https://www.ncsc.gov.uk/report/impact-ai-cyber-threat-now-2027';
const BLETCHLEY = 'https://www.gov.uk/government/publications/ai-safety-summit-2023-the-bletchley-declaration/the-bletchley-declaration-by-countries-attending-the-ai-safety-summit-1-2-november-2023';
const NCTA = 'https://www.cyber.gc.ca/en/guidance/national-cyber-threat-assessment-2025-2026';
const ENISA25 = 'https://www.enisa.europa.eu/sites/default/files/2025-10/ENISA%20Threat%20Landscape%202025%20Booklet.pdf';
const OGL = 'Open Government Licence v3.0 (as the report states)';

export const ASSESSMENTS: CuratedAssessment[] = [
  { key: 'iasr-2026', title: 'International AI Safety Report 2026', issuer: 'International AI Safety Report (Expert Advisory Panel of over 30 countries and international organisations)', issuer_type: 'intergovernmental_report',
    document_type: 'scientific_report', published_on: '2026-02-03', country: 'INT', url: IASR26, publisher: 'International AI Safety Report', licence: OGL,
    quote: 'This Report focuses on ‘emerging risks’: risks that arise at the frontier of AI capabilities.' },
  { key: 'iasr-2025', title: 'International AI Safety Report 2025', issuer: 'International AI Safety Report (backed by 30 countries and international organisations)', issuer_type: 'intergovernmental_report',
    document_type: 'scientific_report', published_on: '2025-01-29', country: 'INT', url: IASR25, publisher: 'International AI Safety Report', licence: OGL,
    quote: 'This report focuses on identifying these risks and evaluating methods for mitigating them.' },
  { key: 'iasr-k1-2025', title: 'International AI Safety Report — First Key Update: Capabilities and Risk Implications', issuer: 'International AI Safety Report', issuer_type: 'intergovernmental_report',
    document_type: 'scientific_report', published_on: '2025-10-15', country: 'INT', url: IASRK1, publisher: 'International AI Safety Report',
    quote: 'These Key Updates ensure that critical developments receive timely attention as the field rapidly evolves.' },
  { key: 'nist-ai-600-1', title: 'NIST AI 600-1: Artificial Intelligence Risk Management Framework: Generative Artificial Intelligence Profile', issuer: 'National Institute of Standards and Technology (NIST), U.S. Department of Commerce',
    issuer_type: 'government_agency', document_type: 'risk_framework', published_on: '2024-07', country: 'US', url: NIST600, publisher: 'NIST', licence: 'US government work (public domain in the United States)',
    quote: 'This document is a cross-sectoral profile of and companion resource for the AI Risk Management Framework (AI RMF 1.0) for Generative AI' },
  { key: 'uk-frontier-ai-2023', title: 'Frontier AI: capabilities and risks – discussion paper', issuer: 'UK Department for Science, Innovation and Technology', issuer_type: 'national_government',
    document_type: 'risk_assessment', published_on: '2023-10-25', country: 'GB', url: UKFRONTIER, publisher: 'GOV.UK', licence: 'Open Government Licence v3.0 (GOV.UK)',
    quote: 'It describes the current state and key trends relating to frontier AI capabilities, and then explores how frontier AI capabilities might evolve in the future and reviews some key risks.' },
  { key: 'ncsc-2024', title: 'The near-term impact of AI on the cyber threat', issuer: 'UK National Cyber Security Centre (NCSC)', issuer_type: 'government_agency',
    document_type: 'threat_assessment', published_on: '2024-01-24', country: 'GB', url: NCSC24, publisher: 'NCSC',
    quote: 'Artificial intelligence (AI) will almost certainly increase the volume and heighten the impact of cyber attacks over the next two years.' },
  { key: 'ncsc-2025', title: 'Impact of AI on cyber threat from now to 2027', issuer: 'UK National Cyber Security Centre (NCSC)', issuer_type: 'government_agency',
    document_type: 'threat_assessment', published_on: '2025-05-07', country: 'GB', url: NCSC25, publisher: 'NCSC',
    quote: 'Artificial intelligence (AI) will almost certainly continue to make elements of cyber intrusion operations more effective and efficient, leading to an increase in frequency and intensity of cyber threats.' },
  { key: 'bletchley-2023', title: 'The Bletchley Declaration by Countries Attending the AI Safety Summit, 1-2 November 2023', issuer: 'Countries attending the AI Safety Summit (Bletchley Park)', issuer_type: 'international_body',
    document_type: 'declaration', published_on: '2023-11-01', country: 'INT', url: BLETCHLEY, publisher: 'GOV.UK', licence: 'Open Government Licence v3.0 (GOV.UK)',
    quote: 'Particular safety risks arise at the ‘frontier’ of AI, understood as being those highly capable general-purpose AI models, including foundation models, that could perform a wide variety of tasks' },
  { key: 'ca-ncta-2025-2026', title: 'National Cyber Threat Assessment 2025-2026', issuer: 'Canadian Centre for Cyber Security (Communications Security Establishment Canada)', issuer_type: 'government_agency',
    document_type: 'threat_assessment', published_on: '2024-10-30', country: 'CA', url: NCTA, publisher: 'Canadian Centre for Cyber Security', date_basis: 'page date modified ("Date modified: 2024-10-30"); the release notice could not be read',
    flag: 'The date is the date the page shows as modified; confirm the release date from the Centre\'s release notice.',
    quote: 'The National Cyber Threat Assessment 2025-2026 (NCTA 2025-2026) highlights the cyber threats facing individuals and organizations in Canada.' },
  { key: 'enisa-tl-2025', title: 'ENISA Threat Landscape 2025 (booklet)', issuer: 'European Union Agency for Cybersecurity (ENISA)', issuer_type: 'government_agency',
    document_type: 'threat_assessment', published_on: '2025-10-01', country: 'EU', url: ENISA25, publisher: 'ENISA',
    quote: 'State-aligned intrusion sets and cybercriminal operators increasingly leverage AI for productivity and optimisation of their malicious activities.' },
];

const A = (assessment: string) => {
  const a = ASSESSMENTS.find((x) => x.key === assessment)!;
  return { assessment, url: a.url, source_title: a.title, publisher: a.publisher, date: a.published_on, licence: a.licence };
};

export const STATEMENTS: CuratedStatement[] = [
  // ---- definitions (one per category, from an official source)
  { key: 'def-cyber', category: 'cyber_risk', role: 'definition', ...A('nist-ai-600-1'), locator: 'Section 2, risk 9 "Information Security"',
    quote: 'Lowered barriers for offensive cyber capabilities, including via automated discovery and exploitation of vulnerabilities to ease hacking, malware, phishing' },
  { key: 'def-bio', category: 'bio_chem_misuse', role: 'definition', ...A('nist-ai-600-1'), locator: 'Section 2, risk 1 "CBRN Information or Capabilities"',
    quote: 'Eased access to or synthesis of materially nefarious information or design capabilities related to chemical, biological, radiological, or nuclear (CBRN) weapons or other dangerous materials or agents.' },
  { key: 'def-misinfo', category: 'misinformation_manipulation', role: 'definition', ...A('nist-ai-600-1'), locator: 'Section 2, risk 8 "Information Integrity"',
    quote: 'Lowered barrier to entry to generate and support the exchange and consumption of content which may not distinguish fact from opinion or fiction or acknowledge uncertainties, or could be leveraged for large-scale dis- and mis-information campaigns.' },
  { key: 'def-bias', category: 'algorithmic_discrimination', role: 'definition', ...A('nist-ai-600-1'), locator: 'Section 2, risk 6 "Harmful Bias or Homogenization"',
    quote: 'Harmful Bias or Homogenization: Amplification and exacerbation of historical, societal, and systemic biases;' },
  { key: 'def-privacy', category: 'privacy', role: 'definition', ...A('nist-ai-600-1'), locator: 'Section 2, risk 4 "Data Privacy"',
    quote: 'Impacts due to leakage and unauthorized use, disclosure, or de-anonymization of biometric, health, location, or other personally identifiable information or sensitive data.' },
  { key: 'def-failures', category: 'incidents_failures', role: 'definition', ...A('nist-ai-600-1'), locator: 'Section 2, risk 2 "Confabulation"',
    quote: 'The production of confidently stated but erroneous or false content (known colloquially as “hallucinations” or “fabrications”) by which users may be misled or deceived.' },
  { key: 'def-autonomy', category: 'autonomous_systems_risk', role: 'definition', ...A('iasr-2026'), locator: '2.2.2 Loss of control, Key information',
    quote: 'Loss of control scenarios are scenarios in which one or more general-purpose AI systems operate outside of anyone’s control, and regaining control is either extremely costly or impossible.' },
  { key: 'def-content', category: 'harmful_content_fraud', role: 'definition', ...A('iasr-2026'), locator: '2.1.1 AI-generated content and criminal activity, Key information',
    quote: 'General-purpose AI systems can generate realistic text, audio, images, and video, which can be used for criminal purposes such as fraud, extortion, defamation, non-consensual intimate imagery, and child sexual abuse material.' },
  { key: 'def-power', category: 'power_concentration', role: 'definition', ...A('iasr-2025'), locator: 'Key Definitions',
    quote: 'Market concentration: The degree to which a small number of companies control an industry, leading to reduced competition and increased control over pricing and innovation.' },
  { key: 'def-infra', category: 'critical_infrastructure', role: 'definition', ...A('iasr-2025'), locator: 'Key Definitions ("Single point of failure")',
    quote: 'For example, if a single AI system plays a central role in the economy or critical infrastructure, its malfunctioning could cause widespread disruptions across society.' },
  { key: 'def-systemic', category: 'systemic_risk', role: 'definition', ...A('iasr-2025'), locator: 'Executive summary',
    quote: 'Systemic risks: beyond the risks directly posed by capabilities of individual models, widespread deployment of general-purpose AI is associated with several broader systemic risks.' },
  { key: 'def-labour', category: 'labour_displacement', role: 'definition', ...A('uk-frontier-ai-2023'), locator: '"Labour market disruption"',
    quote: 'Economists view disruption and displacement in labour markets as one of the risks through which rapid advances in AI may affect citizens and reduce social welfare.' },

  // ---- International AI Safety Report 2026
  { key: 'iasr26-fraud', category: 'harmful_content_fraud', role: 'assessment', level: 'documented_events', ...A('iasr-2026'), locator: '2.1.1, Key information',
    quote: 'For example, there are documented incidents of scammers using voice clones and deepfakes to impersonate executives or family members, and trick victims into transferring money.' },
  { key: 'iasr26-persuasion', category: 'misinformation_manipulation', role: 'assessment', level: 'potential_risk', ...A('iasr-2026'), locator: '2.1.2, Key information',
    quote: 'In experimental settings, AI systems are often at least as effective as non-expert human participants at persuading other people to change their views. Evidence on their effectiveness in real-world settings, however, remains limited.' },
  { key: 'iasr26-cyber', category: 'cyber_risk', role: 'assessment', level: 'documented_events', ...A('iasr-2026'), locator: '2.1.3, Key information',
    quote: 'There is now strong evidence that criminal groups and state-sponsored attackers actively use AI in their cyber operations.' },
  { key: 'iasr26-cyber-autonomy', category: 'cyber_risk', role: 'assessment', level: 'potential_risk', ...A('iasr-2026'), locator: '2.1.3, Key information',
    quote: 'AI systems are automating more parts of cyberattacks, but cannot yet execute them autonomously.' },
  { key: 'iasr26-bio', category: 'bio_chem_misuse', role: 'assessment', level: 'potential_risk', ...A('iasr-2026'), locator: '2.1.4, Key information',
    quote: 'However, substantial uncertainty remains about how these capabilities affect risk in practice, given material barriers to weapons production and the difficulty of conducting uplift studies.' },
  { key: 'iasr26-reliability', category: 'incidents_failures', role: 'assessment', level: 'documented_events', ...A('iasr-2026'), locator: '2.2.1, Key information',
    quote: 'Many kinds of failures, such as hallucinations, have generally become less likely, but systems still commonly make mistakes when performing more complex tasks.' },
  { key: 'iasr26-control', category: 'autonomous_systems_risk', role: 'assessment', level: 'speculative_scenario', ...A('iasr-2026'), locator: '2.2.2, Key information',
    quote: 'These hypothesised scenarios vary in their severity, but some experts give credence to outcomes as severe as the marginalisation or extinction of humanity.' },
  { key: 'iasr26-control-experts', category: 'autonomous_systems_risk', role: 'assessment', level: 'speculative_scenario', ...A('iasr-2026'), locator: '2.2.2, Key information',
    quote: 'Expert opinion on the likelihood of loss of control varies greatly.' },
  { key: 'iasr26-labour-documented', category: 'labour_displacement', role: 'assessment', level: 'documented_events', ...A('iasr-2026'), locator: '2.3.1, Key information',
    quote: 'However, multiple other studies found declining employment for early-career workers in the most AI-exposed occupations since late 2022, while employment for older workers in these same occupations remained stable or grew.' },
  { key: 'iasr26-labour-future', category: 'labour_displacement', role: 'assessment', level: 'speculative_scenario', ...A('iasr-2026'), locator: '2.3.1, Key information',
    quote: 'Others argue that, if AI surpasses human performance across nearly all tasks, it will significantly reduce wage levels and employment rates.' },

  // ---- International AI Safety Report 2025
  { key: 'iasr25-power', category: 'power_concentration', role: 'assessment', level: 'potential_risk', ...A('iasr-2025'), locator: 'Executive summary, systemic risks',
    quote: 'A small number of companies currently dominate the market for general-purpose AI. This market concentration could make societies more vulnerable to several systemic risks.' },
  { key: 'iasr25-infra', category: 'critical_infrastructure', role: 'assessment', level: 'potential_risk', ...A('iasr-2025'), locator: 'Executive summary, systemic risks',
    quote: 'For instance, if organisations across critical sectors, such as finance or healthcare, all rely on a small number of general-purpose AI systems, then a bug or vulnerability in such a system could cause simultaneous failures and disruptions on a broad scale.' },
  { key: 'iasr25-privacy', category: 'privacy', role: 'assessment', level: 'potential_risk', ...A('iasr-2025'), locator: 'Executive summary, systemic risks',
    quote: 'However, so far, researchers have not found evidence of widespread privacy violations associated with general-purpose AI.' },
  { key: 'iasr25-bias', category: 'algorithmic_discrimination', role: 'assessment', level: 'documented_events', ...A('iasr-2025'), locator: '2.2.2 Bias, Key information',
    quote: 'General-purpose AI systems can amplify social and political biases, causing concrete harm.' },
  { key: 'iasr25-control', category: 'autonomous_systems_risk', role: 'assessment', level: 'speculative_scenario', ...A('iasr-2025'), locator: 'Executive summary, malfunctions',
    quote: 'There is broad consensus that current general-purpose AI lacks the capabilities to pose this risk.' },
  { key: 'iasr25-labour', category: 'labour_displacement', role: 'assessment', level: 'potential_risk', ...A('iasr-2025'), locator: 'Executive summary, systemic risks',
    quote: 'General-purpose AI, especially if it continues to advance rapidly, has the potential to automate a very wide range of tasks, which could have a significant effect on the labour market.' },
  { key: 'iasr25-reliability', category: 'incidents_failures', role: 'assessment', level: 'documented_events', ...A('iasr-2025'), locator: 'Executive summary, malfunctions',
    quote: 'There are a number of known cases of harm from reliability issues, but still limited evidence on exactly how widespread different forms of this problem are.' },
  { key: 'iasr25-cyber-infra', category: 'critical_infrastructure', role: 'assessment', level: 'potential_risk', ...A('iasr-2025'), locator: '2.1.3 Cyber offence',
    quote: 'Malicious actors of varying skill levels can leverage these capabilities against people, organisations, and critical infrastructure such as power grids.' },

  // ---- International AI Safety Report, First Key Update (October 2025)
  { key: 'iasrk1-cyber', category: 'cyber_risk', role: 'assessment', level: 'documented_events', ...A('iasr-k1-2025'),
    quote: 'AI systems are increasingly being used by both malicious actors and defenders in the cyber domain.' },
  { key: 'iasrk1-bio', category: 'bio_chem_misuse', role: 'assessment', level: 'potential_risk', ...A('iasr-k1-2025'),
    quote: 'Multiple leading developers have recently released their most advanced models with additional safeguards and mitigations to prevent misuse of these models’ chemical, biological, radiological, and nuclear knowledge.' },
  { key: 'iasrk1-labour', category: 'labour_displacement', role: 'assessment', level: 'potential_risk', ...A('iasr-k1-2025'),
    quote: 'Despite broad AI adoption, aggregate labour market effects remain limited.' },

  // ---- UK DSIT, Frontier AI: capabilities and risks (2023)
  { key: 'ukfrontier-power', category: 'power_concentration', role: 'assessment', level: 'potential_risk', ...A('uk-frontier-ai-2023'), locator: '"There may be significant concentration of market power in AI"',
    quote: 'Researchers and regulators have begun to explore the likelihood of high concentration of market power among frontier AI developers.' },
  { key: 'ukfrontier-control', category: 'autonomous_systems_risk', role: 'assessment', level: 'speculative_scenario', ...A('uk-frontier-ai-2023'), locator: 'Loss of control',
    flag: 'Evidence level: the words say "could allow" inside the paper\'s loss-of-control discussion — potential risk and speculative scenario are both arguable; decide.',
    quote: 'Offensive cyber capabilities could allow AI systems to gain access to money, computing resources, and critical infrastructure.' },

  // ---- UK NCSC
  { key: 'ncsc24-cyber', category: 'cyber_risk', role: 'assessment', level: 'documented_events', ...A('ncsc-2024'), locator: 'Key judgements',
    quote: 'All types of cyber threat actor – state and non-state, skilled and less skilled – are already using AI, to varying degrees.' },
  { key: 'ncsc25-cyber', category: 'cyber_risk', role: 'assessment', level: 'documented_events', ...A('ncsc-2025'), locator: 'Assessment',
    quote: 'Cyber threat actors are almost certainly already using AI to enhance existing tactics, techniques and procedures (TTPs) in victim reconnaissance, vulnerability research and exploit development' },
  { key: 'ncsc25-cni', category: 'critical_infrastructure', role: 'assessment', level: 'potential_risk', ...A('ncsc-2025'), locator: 'Key judgements',
    quote: 'The growing incorporation of AI models and systems across the UK’s technology base, and particularly within critical national infrastructure (CNI), almost certainly presents an increased attack surface for adversaries to exploit.' },

  // ---- Bletchley Declaration (2023)
  // potential risk by the written rule ('may arise', no real-world occurrence): corrected after the fact-check of 1 Dec 2026
  { key: 'bletchley-control', category: 'autonomous_systems_risk', role: 'assessment', level: 'potential_risk', ...A('bletchley-2023'),
    quote: 'Substantial risks may arise from potential intentional misuse or unintended issues of control relating to alignment with human intent.' },
  { key: 'bletchley-domains', category: 'bio_chem_misuse', role: 'assessment', level: 'potential_risk', ...A('bletchley-2023'),
    quote: 'We are especially concerned by such risks in domains such as cybersecurity and biotechnology, as well as where frontier AI systems may amplify risks such as disinformation.' },
  { key: 'bletchley-systemic', category: 'systemic_risk', role: 'assessment', level: 'potential_risk', ...A('bletchley-2023'),
    quote: 'There is potential for serious, even catastrophic, harm, either deliberate or unintentional, stemming from the most significant capabilities of these AI models.' },

  // ---- Canada NCTA 2025-2026
  { key: 'ncta-influence', category: 'misinformation_manipulation', role: 'assessment', level: 'documented_events', ...A('ca-ncta-2025-2026'),
    quote: 'a growing number of countries, including the PRC, Russia, Iran, and Israel, have reportedly incorporated fake or deceptive AI-generated articles, images, and videos (deepfakes) in their online influence operations' },
  { key: 'ncta-deepfakes', category: 'harmful_content_fraud', role: 'assessment', level: 'potential_risk', ...A('ca-ncta-2025-2026'),
    quote: 'Generative AI tools enable cyber threat actors to create realistic audio and visual content impersonating trusted individuals (i.e., deepfakes).' },

  // ---- ENISA Threat Landscape 2025
  { key: 'enisa25-cyber', category: 'cyber_risk', role: 'assessment', level: 'documented_events', ...A('enisa-tl-2025'), locator: 'Threat-centric overview',
    quote: 'State-aligned intrusion sets and cybercriminal operators increasingly leverage AI for productivity and optimisation of their malicious activities.' },
];

/** The risks an assessment ASSESSES and the risks it DEFINES: the categories of its statements (held once, in the register). */
export const risksOf = (assessment: string) => [...new Set(STATEMENTS.filter((s) => s.assessment === assessment && s.role === 'assessment').map((s) => s.category))];
export const definedOf = (assessment: string) => [...new Set(STATEMENTS.filter((s) => s.assessment === assessment && s.role === 'definition').map((s) => s.category))];

/** Growth list: official documents to add (a person reads them and adds their statements). */
export const TO_ADD = [
  { title: 'ENISA Threat Landscape 2026', issuer: 'ENISA', note: 'the 2026 edition exists while the tracker holds the 2025 edition (fact-check, 1 Dec 2026)' },
];

/** Government security advisories on misuse of AI (security-incidents tracker; read by a person, re-checked monthly). */
export interface CuratedAdvisory {
  key: string; issuer: string; country: string; url: string; title: string; reported_on: string; activity_date?: string; actor_stated: string;
  actor_type: 'state_linked' | 'criminal' | 'commercial' | 'researcher' | 'not_stated'; techniques: string[]; categories: string[]; affected_system: string; quote: string;
}
export const ADVISORIES: CuratedAdvisory[] = [
  { key: 'fbi-ic3-psa-241203', issuer: 'Federal Bureau of Investigation (Internet Crime Complaint Center)', country: 'US', url: 'https://www.ic3.gov/PSA/2024/PSA241203',
    title: 'Criminals Use Generative Artificial Intelligence to Facilitate Financial Fraud', reported_on: '2024-12-03', actor_stated: 'criminals', actor_type: 'criminal',
    techniques: ['fraud_scam', 'deepfake_impersonation'], categories: ['harmful_content_fraud'], affected_system: 'Generative AI tools (as the announcement describes them)',
    quote: 'The FBI is warning the public that criminals exploit generative artificial intelligence (AI) to commit fraud on a larger scale which increases the believability of their schemes.' },
  { key: 'fbi-ic3-psa-250515', issuer: 'Federal Bureau of Investigation (Internet Crime Complaint Center)', country: 'US', url: 'https://www.ic3.gov/PSA/2025/PSA250515',
    title: 'Senior US Officials Impersonated in Malicious Messaging Campaign', reported_on: '2025-05-15', activity_date: '2025-04', actor_stated: 'malicious actors', actor_type: 'not_stated',
    techniques: ['deepfake_impersonation', 'phishing_social_engineering'], categories: ['harmful_content_fraud'], affected_system: 'AI-generated voice messages (as the announcement describes them)',
    quote: 'The malicious actors have sent text messages and AI-generated voice messages' },
];
