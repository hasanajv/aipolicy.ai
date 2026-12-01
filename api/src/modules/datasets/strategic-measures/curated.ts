// The curated list of strategic measures read from official pages (AI Geopolitics & Strategic Intelligence observatory;
// docs/OBSERVATORIES.md §26). A person keeps this list; US export-control RULES are not here — they come from the Federal
// Register API automatically (collect.ts). Every entry was checked on 1 Dec 2026 by fetching its official page or document
// through the platform's HTTP client (robots.txt honoured); each quote is that text word for word (comparison rule:
// modules/observatories/quoted.ts). The monthly collection reads each page again; an entry is a candidate only when every
// quote is still there.
//
// INCLUSION (written, owner rule "no garbage"):
//   threshold       a number written in a law, regulation, executive order or official guidance that triggers obligations
//                   or a legal presumption (training compute, computing capacity, users, revenue); quoted from the
//                   instrument or the issuing authority's own page; its status with the status's own source.
//   export_control  a national export-control measure on AI chips or chip-making equipment, or a chip subsidy / industrial
//                   policy act, announced on the government's own site.
//   investment      a public AI investment the government itself announces with an amount; amounts as stated, never
//                   converted or added up across currencies; "mobilise" (public and private money) kept apart from public
//                   spending by its type.
// National strategies, action plans and agreements are in the Global AI Law & Standards Database: never items here.
//
// Not included on 1 Dec 2026 (could not be read from an official source by the platform's client; a person may add them):
//   EUR-Lex (the AI Act's own text) answered 202 with a challenge page — the Commission's Q&A pages were used instead;
//   California SB 53 thresholds (leginfo.legislature.ca.gov disallows robots on bill texts); New York RAISE Act (nysenate.gov
//   answered 403); Japan's METI export-control notices (robots.txt disallows /english/press/); China's MOFCOM announcements
//   (www.mofcom.gov.cn disallows robots; the English gazette is reachable but lists its issues by script and in Chinese);
//   India's IndiaAI Mission budget (pib.gov.in and indiaai.gov.in disallow robots); the EU AI Continent page (robots).
export interface CuratedMeasure {
  key: string; track: 'threshold' | 'export_control' | 'investment'; jurisdiction: string; measure_type: string;
  title: string; instrument_title: string; issuing_body: string; event_date: string | null; effective_date?: string | null;
  status?: string | null; status_quote?: string; status_url?: string;
  threshold_text?: string; threshold_log10?: number; threshold_unit?: string; threshold_triggers?: string; article?: string;
  amount_text?: string; amount_value?: number; currency?: string; purpose?: string;
  ls_record_id?: string;
  source_url: string; source_publisher: string; source_quote: string;
  /** Where the quote is checked when it is not the page itself (an official API answering for the same page). */
  check_url?: string;
  /** Other quotes on the same page (e.g. the date line). */
  extra_quotes?: string[];
  evidence_status: 'official_record' | 'announced_by_actor';
  checked_on: string;
}
const C = '2026-12-01';
const GPAI_QA = 'https://digital-strategy.ec.europa.eu/en/faqs/general-purpose-ai-models-ai-act-questions-answers';
const EO14110 = 'https://www.govinfo.gov/content/pkg/FR-2023-11-01/pdf/2023-24283.pdf';
const EO14148 = 'https://www.govinfo.gov/content/pkg/FR-2025-01-28/pdf/2025-01901.pdf';
const EO_REVOKED = 'Executive Order 14110 of October 30, 2023';
const LS = { aiAct: 'f51814ed-8d2b-41a8-b418-f4609dcfafb9', eo14110: '64d38448-19e7-4f91-a3f4-a5633ff1d7dc', pbia: '2bdb6ed5-6ec9-425c-9b7a-869f71fefd38' };

export const CURATED_MEASURES: CuratedMeasure[] = [
  // ------------------------------------------------------------------ thresholds
  { key: 'eu-ai-act-art51-1e25', track: 'threshold', jurisdiction: 'EU', measure_type: 'compute_threshold', title: 'EU AI Act — training-compute threshold for general-purpose AI models with systemic risk',
    instrument_title: 'Artificial Intelligence Act (Regulation (EU) 2024/1689)', issuing_body: 'European Union', event_date: null, effective_date: '2025-08-02',
    status: 'applies_from', status_quote: 'The obligations for providers of general-purpose AI models apply from 2 August 2025 (Article 113(b) AI Act)', status_url: GPAI_QA,
    threshold_text: '10^25 floating-point operations (FLOP) used for training the model', threshold_log10: 25, threshold_unit: 'training_operations',
    threshold_triggers: 'Presumption of high-impact capabilities: classification as a general-purpose AI model with systemic risk; notification of the Commission and the obligations of Article 55.',
    article: 'Article 51(1)(a) and (2) AI Act', ls_record_id: LS.aiAct, source_url: GPAI_QA, source_publisher: 'European Commission',
    source_quote: 'the AI Act lays down a threshold of 10^25 floating-point operations (FLOP) used for training the model (Article 51(1)(a) and (2) AI Act)',
    extra_quotes: ['notify the Commission without delay and in any event within two weeks after that requirement is met or it becomes known that it will be met'], evidence_status: 'official_record', checked_on: C },
  { key: 'eu-gpai-guidelines-1e23', track: 'threshold', jurisdiction: 'EU', measure_type: 'compute_threshold', title: 'EU Commission guidelines — indicative training-compute criterion for a general-purpose AI model',
    instrument_title: 'Commission guidelines for providers of general-purpose AI models', issuing_body: 'European Commission', event_date: null, effective_date: '2025-08-02',
    status: 'guidance', status_quote: 'These obligations entered into application on 2 August 2025.', status_url: 'https://digital-strategy.ec.europa.eu/en/policies/guidelines-gpai-providers',
    threshold_text: 'training compute greater than 10^23 FLOP (and the model can generate language, text-to-image or text-to-video)', threshold_log10: 23, threshold_unit: 'training_operations',
    threshold_triggers: 'Indicative criterion for a model to be considered a general-purpose AI model (obligations of Article 53 AI Act).',
    article: 'Commission guidelines on general-purpose AI models (indicative criterion)', ls_record_id: LS.aiAct, source_url: GPAI_QA, source_publisher: 'European Commission',
    source_quote: 'an indicative criterion for a model to be considered a general-purpose AI model is that its training compute is greater than 10^23 FLOP and it can generate language (whether in the form of text or audio), text-to-image, or text-to-video.',
    evidence_status: 'official_record', checked_on: C },
  { key: 'us-eo14110-4-2-b-model', track: 'threshold', jurisdiction: 'US', measure_type: 'compute_threshold', title: 'US Executive Order 14110 — reporting threshold for models (training compute)',
    instrument_title: 'Executive Order 14110 (Safe, Secure, and Trustworthy Development and Use of Artificial Intelligence)', issuing_body: 'The President of the United States', event_date: '2023-10-30', effective_date: '2023-10-30',
    status: 'revoked', status_quote: EO_REVOKED, status_url: EO14148,
    threshold_text: 'greater than 10^26 integer or floating-point operations', threshold_log10: 26, threshold_unit: 'training_operations',
    threshold_triggers: 'Reporting requirements to the Secretary of Commerce for dual-use foundation models (until technical conditions are defined).',
    article: 'Sec. 4.2(b)(i)', ls_record_id: LS.eo14110, source_url: EO14110, source_publisher: 'Federal Register (govinfo.gov)',
    source_quote: 'any model that was trained using a quantity of computing power greater than 10^26 integer or floating-point operations', extra_quotes: ['Executive Order 14110 of October 30, 2023'],
    evidence_status: 'official_record', checked_on: C },
  { key: 'us-eo14110-4-2-b-bio', track: 'threshold', jurisdiction: 'US', measure_type: 'compute_threshold', title: 'US Executive Order 14110 — reporting threshold for models trained on biological sequence data',
    instrument_title: 'Executive Order 14110 (Safe, Secure, and Trustworthy Development and Use of Artificial Intelligence)', issuing_body: 'The President of the United States', event_date: '2023-10-30', effective_date: '2023-10-30',
    status: 'revoked', status_quote: EO_REVOKED, status_url: EO14148,
    threshold_text: 'greater than 10^23 integer or floating-point operations, using primarily biological sequence data', threshold_log10: 23, threshold_unit: 'training_operations',
    threshold_triggers: 'Reporting requirements for models trained primarily on biological sequence data.',
    article: 'Sec. 4.2(b)(i)', ls_record_id: LS.eo14110, source_url: EO14110, source_publisher: 'Federal Register (govinfo.gov)',
    source_quote: 'using primarily biological sequence data and using a quantity of computing power greater than 10^23 integer or floating-point operations', evidence_status: 'official_record', checked_on: C },
  { key: 'us-eo14110-4-2-b-cluster', track: 'threshold', jurisdiction: 'US', measure_type: 'compute_threshold', title: 'US Executive Order 14110 — reporting threshold for computing clusters',
    instrument_title: 'Executive Order 14110 (Safe, Secure, and Trustworthy Development and Use of Artificial Intelligence)', issuing_body: 'The President of the United States', event_date: '2023-10-30', effective_date: '2023-10-30',
    status: 'revoked', status_quote: EO_REVOKED, status_url: EO14148,
    threshold_text: 'a theoretical maximum computing capacity of 10^20 integer or floating-point operations per second for training AI', threshold_log10: 20, threshold_unit: 'operations_per_second',
    threshold_triggers: 'Reporting requirements for computing clusters (machines co-located in a single datacenter, networking over 100 Gbit/s).',
    article: 'Sec. 4.2(b)(ii)', ls_record_id: LS.eo14110, source_url: EO14110, source_publisher: 'Federal Register (govinfo.gov)',
    source_quote: 'having a theoretical maximum computing capacity of 10^20 integer or floating-point operations per second for training AI', evidence_status: 'official_record', checked_on: C },
  { key: 'us-bis-ai-diffusion-4e091', track: 'threshold', jurisdiction: 'US', measure_type: 'compute_threshold', title: 'US AI Diffusion rule — licence requirement for closed model weights (training compute)',
    instrument_title: 'Framework for Artificial Intelligence Diffusion (interim final rule)', issuing_body: 'Bureau of Industry and Security', event_date: '2025-01-15', effective_date: null,
    status: 'rescinded', status_quote: 'Today, the Department of Commerce (DOC) announced a rescission of the Biden Administration’s AI Diffusion Rule',
    status_url: 'https://www.bis.gov/press-release/department-commerce-rescinds-biden-era-artificial-intelligence-diffusion-rule-strengthens-chip-related',
    threshold_text: 'trained on more than 10^26 computational operations', threshold_log10: 26, threshold_unit: 'training_operations',
    threshold_triggers: 'A licence to export, reexport or transfer the model weights of closed-weight AI models (ECCN 4E091).',
    article: 'ECCN 4E091 (Export Administration Regulations)', source_url: 'https://www.govinfo.gov/content/pkg/FR-2025-01-15/pdf/2025-00636.pdf', source_publisher: 'Federal Register (govinfo.gov)',
    source_quote: 'BIS is requiring a license to export, reexport, or transfer (in-country) the model weights of any closed-weight AI model—i.e., a model with weights that are not published— that has been trained on more than 10^26 computational operations.',
    evidence_status: 'official_record', checked_on: C },
  // ------------------------------------------------------------------ export controls and chip policy (not in the Federal Register)
  { key: 'nl-sme-2024-09', track: 'export_control', jurisdiction: 'NL', measure_type: 'equipment_control', title: 'Netherlands — national export control on advanced semiconductor manufacturing equipment expanded',
    instrument_title: 'National export control measure for advanced semiconductor manufacturing equipment', issuing_body: 'Government of the Netherlands', event_date: '2024-09-06', effective_date: '2024-09-07', status: 'applies_from',
    source_url: 'https://www.government.nl/latest/news/2024/09/06/the-netherlands-expands-export-control-measure-advanced-semiconductor-manufacturing-equipment', source_publisher: 'Government of the Netherlands',
    source_quote: 'As of 7 September 2024, the national export control measure applicable to advanced semiconductor manufacturing equipment will be expanded, making more types of equipment subject to a national authorisation requirement.',
    evidence_status: 'official_record', checked_on: C },
  { key: 'nl-sme-2025-04', track: 'export_control', jurisdiction: 'NL', measure_type: 'equipment_control', title: 'Netherlands — national export control on advanced semiconductor manufacturing equipment modified',
    instrument_title: 'National export control measure for advanced semiconductor manufacturing equipment', issuing_body: 'Government of the Netherlands', event_date: '2025-01-15', effective_date: '2025-04-01', status: 'applies_from',
    source_url: 'https://www.government.nl/latest/news/2025/01/15/klever-export-controls-on-advanced-semiconductor-manufacturing-equipment-to-be-tightened', source_publisher: 'Government of the Netherlands',
    source_quote: 'On 1 April 2025 the Netherlands will modify its national export control measure for advanced semiconductor manufacturing equipment.',
    extra_quotes: ['This new authorisation requirement is the second time the national export control measure has been amended since it was introduced on 1 September 2023.'], evidence_status: 'official_record', checked_on: C },
  { key: 'eu-chips-act-2023', track: 'export_control', jurisdiction: 'EU', measure_type: 'subsidy_industrial', title: 'EU — European Chips Act enters into force',
    instrument_title: 'European Chips Act (Chips Act Regulation)', issuing_body: 'European Union', event_date: '2023-09-21', effective_date: '2023-09-21', status: 'in_force',
    source_url: 'https://digital-strategy.ec.europa.eu/en/policies/european-chips-act', source_publisher: 'European Commission',
    source_quote: 'A proposal for a Chips Act Regulation, which was adopted by the Council and the Parliament on 13 September and entered into force on 21 September 2023',
    evidence_status: 'official_record', checked_on: C },
  // ------------------------------------------------------------------ public AI investments (as stated)
  { key: 'ca-budget-2024-ai', track: 'investment', jurisdiction: 'CA', measure_type: 'public_investment', title: 'Canada — Budget 2024: targeted AI support',
    instrument_title: 'Budget 2024, Chapter 4: Economic Growth for Every Generation', issuing_body: 'Government of Canada (Department of Finance)', event_date: '2024', status: 'announced',
    amount_text: '$2.4 billion', amount_value: 2.4e9, currency: 'CAD', purpose: 'Targeted AI support, including an AI Compute Access Fund and a Canadian AI Sovereign Compute Strategy',
    source_url: 'https://budget.canada.ca/2024/report-rapport/chap4-en.html', source_publisher: 'Government of Canada',
    source_quote: 'To secure Canada\'s AI advantage Budget 2024 announces a monumental increase in targeted AI support of $2.4 billion',
    extra_quotes: ['$2 billion over five years, starting in 2024-25, to launch a new AI Compute Access Fund and Canadian AI Sovereign Compute Strategy'], evidence_status: 'announced_by_actor', checked_on: C },
  { key: 'eu-investai-2025', track: 'investment', jurisdiction: 'EU', measure_type: 'public_private_mobilisation', title: 'EU — InvestAI initiative to mobilise investment in AI',
    instrument_title: 'InvestAI initiative', issuing_body: 'European Commission', event_date: '2025-02-11', status: 'announced',
    amount_text: '€200 billion', amount_value: 2e11, currency: 'EUR', purpose: 'To mobilise investment in artificial intelligence, including AI gigafactories (public and private money)',
    source_url: 'https://ec.europa.eu/commission/presscorner/detail/en/ip_25_467', check_url: 'https://ec.europa.eu/commission/presscorner/api/documents?reference=IP/25/467&language=en', source_publisher: 'European Commission',
    source_quote: 'EU launches InvestAI initiative to mobilise €200 billion of investment in artificial intelligence', evidence_status: 'announced_by_actor', checked_on: C },
  { key: 'br-pbia-2024', track: 'investment', jurisdiction: 'BR', measure_type: 'public_investment', title: 'Brazil — Brazilian AI Plan: stated investment over four years',
    instrument_title: 'Plano Brasileiro de Inteligência Artificial (PBIA) 2024–2028', issuing_body: 'Ministério da Ciência, Tecnologia e Inovação', event_date: '2024-07-30', status: 'announced',
    amount_text: 'até R$ 23 bilhões em quatro anos', amount_value: 2.3e10, currency: 'BRL', purpose: 'The Brazilian AI Plan, including a supercomputer (budget, FNDCT, private counterparts and other sources, as stated)',
    ls_record_id: LS.pbia, source_url: 'https://www.gov.br/mcti/pt-br/acompanhe-o-mcti/noticias/2024/07/plano-brasileiro-de-ia-tera-supercomputador-e-investimento-de-r-23-bilhoes-em-quatro-anos', source_publisher: 'Ministério da Ciência, Tecnologia e Inovação',
    source_quote: 'O plano prevê a compra de um dos cinco supercomputadores mais potentes do mundo e investimento de até R$ 23 bilhões em quatro anos.',
    extra_quotes: ['Publicado em 30/07/2024', 'O investimento de R$ 23 bilhões virá do orçamento, do FNDCT, de contrapartidas do setor privado, entre outras fontes de recursos.'], evidence_status: 'announced_by_actor', checked_on: C },
];

/** Status set by an official source after a Federal Register rule (the collector proposes it with the rule; a person decides). */
export const FR_STATUS: Record<string, { status: string; status_quote: string; status_url: string }> = {
  '2025-00636': { status: 'rescinded', status_quote: 'Today, the Department of Commerce (DOC) announced a rescission of the Biden Administration’s AI Diffusion Rule',
    status_url: 'https://www.bis.gov/press-release/department-commerce-rescinds-biden-era-artificial-intelligence-diffusion-rule-strengthens-chip-related' },
};
