// AI Law Provision Matrix — the codebook (docs/LAW-PROVISION-MATRIX.md). One source for the database (lpm_provisions),
// the public API, the admin page and the documentation. Cells are coded from the official text (release 1: by an AI
// model the owner chose for this job, 1 Dec 2026, with a second pass) and become public only when a person approves them.
//
// A released codebook version is never edited: a change of meaning is a new version (CODEBOOKS gains an entry) and the
// cells coded under the old one keep its number. Labels and definitions are DRAFT wording (docs/WORDING-PACK-PROVISIONS.md).

export const THEMES = [
  { key: 'scope', label: 'Scope and definitions' },
  { key: 'risk', label: 'Risk approach' },
  { key: 'obligations', label: 'Obligations' },
  { key: 'gpai', label: 'General-purpose and frontier models' },
  { key: 'rights', label: 'Rights and remedies' },
  { key: 'governance', label: 'Governance and enforcement' },
] as const;
export type ThemeKey = (typeof THEMES)[number]['key'];

/** The coding values, in display order. "Absent" is a statement about the text read, never about the law in practice. */
export const VALUES = [
  { key: 'present', label: 'Present', definition: 'The text contains the provision as defined, for the persons it regulates. The cell gives the article and a quotation.' },
  { key: 'partial', label: 'Partly', definition: 'The text addresses the subject only in part: as a duty to endeavour or a principle, for a narrow group of actors only, by cross-reference to another act, or with the detail left to later rules. The note says which.' },
  { key: 'absent', label: 'Not found', definition: 'Not found in the text as coded on the coding date. A statement about the text that was read, not an interpretation: other laws of the same jurisdiction may cover the subject.' },
  { key: 'not_applicable', label: 'Not applicable', definition: 'The provision cannot arise because it depends on another provision that the text does not contain (see the codebook entry).' },
  { key: 'unclear', label: 'Unclear', definition: 'The text is ambiguous on the point and the coder did not choose. The note explains the ambiguity.' },
] as const;
export type CellValue = (typeof VALUES)[number]['key'];
export const VALUE_KEYS: readonly CellValue[] = VALUES.map((v) => v.key);

/** A structured field recorded beside the value where the provision calls for one. Amounts keep the currency of the text. */
export interface StructuredField { key: string; label: string; kind: 'text' | 'number' | 'date' | 'list' | 'dates' }
export interface Provision {
  key: string; theme: ThemeKey; label: string;
  /** The question the coder answers, in plain words. */
  question: string;
  /** What counts, and what is coded elsewhere. */
  definition: string;
  structured?: StructuredField[];
  /** "Not applicable" is used only when the provision named here is coded "absent". */
  depends_on?: string;
}

const P = (key: string, theme: ThemeKey, label: string, question: string, definition: string, structured?: StructuredField[], depends_on?: string): Provision =>
  ({ key, theme, label, question, definition, ...(structured ? { structured } : {}), ...(depends_on ? { depends_on } : {}) });

const V1: Provision[] = [
  // Scope and definitions
  P('ai_definition', 'scope', 'Definition of AI', 'Does the text define artificial intelligence, an AI system or the technology it regulates?',
    'An express definition of "artificial intelligence", "AI system", "AI model" or of the regulated technology (for example "automated decision-making technology"). The term defined is recorded.',
    [{ key: 'term', label: 'Term defined', kind: 'text' }]),
  P('territorial_scope', 'scope', 'Territorial scope', 'Does the text say where, or to whom by place, it applies?',
    'A statement of reach by territory: established in, doing business in, placed on the market in, used in or having effects in the jurisdiction. Whether the text reaches actors outside the jurisdiction is recorded as yes, no or not stated.',
    [{ key: 'extraterritorial', label: 'Reaches actors outside the jurisdiction', kind: 'text' }]),
  P('exempt_defence', 'scope', 'Exemption: military, defence, national security', 'Does the text exclude military, defence or national security uses?',
    'An express exclusion of AI developed or used for military, defence or national security purposes. Narrower carve-outs for government activity are coded "partly".'),
  P('exempt_research', 'scope', 'Exemption: research and development', 'Does the text exclude research, development or testing?',
    'An express exclusion or lighter regime for scientific research, development or testing before a system is placed on the market or deployed. A rule that merely delays duties until deployment is coded "partly".'),
  P('exempt_open_source', 'scope', 'Exemption: open source', 'Does the text exclude or treat more lightly open-source AI?',
    'An express exclusion or lighter treatment for AI systems or models released under free or open-source terms.'),
  // Risk approach
  P('risk_tiers', 'risk', 'Risk classification', 'Does the text sort AI into classes with different legal consequences?',
    'Two or more named classes of AI systems, models or uses, defined by risk or impact, each with its own legal consequences. A single regulated class is coded "not found"; one heightened group without a wider scheme is coded "partly". Classes of operator by size are coded under the threshold provision.',
    [{ key: 'tiers', label: 'Classes', kind: 'list' }]),
  P('prohibited_practices', 'risk', 'Prohibited practices', 'Does the text ban specified AI uses or practices outright?',
    'An outright ban on specified AI uses, practices or kinds of system (not conditions for lawful use). The banned practices are listed.',
    [{ key: 'practices', label: 'Practices banned', kind: 'list' }]),
  P('high_risk_categories', 'risk', 'High-risk categories', 'Does the text define a class of high-risk or high-impact AI by listed areas?',
    'A defined class of high-risk, high-impact or consequential AI uses, set out by areas or sectors. The term used by the text and the areas are recorded. A heightened group defined by another kind of criterion is coded "partly".',
    [{ key: 'term', label: 'Term used', kind: 'text' }, { key: 'areas', label: 'Areas listed', kind: 'list' }]),
  // Obligations
  P('risk_management', 'obligations', 'Risk management', 'Must regulated persons run a process to identify, assess and reduce risks?',
    'A duty to establish a risk management system, programme, framework or plan covering the identification, assessment and mitigation of risks. A framework that matters only as a defence is coded "partly".'),
  P('impact_assessment', 'obligations', 'Impact assessment', 'Must the effect on people or their rights be assessed?',
    'A duty to assess the impact of an AI system on individuals, fundamental rights or society before or during use (impact assessment, fundamental rights impact assessment). Assessments of technical or security risk are coded under risk management or conformity assessment.'),
  P('data_governance', 'obligations', 'Data governance', 'Does the text set requirements for training or input data?',
    'Requirements on the quality, lawfulness, security or management of the data used to train, validate, test or operate AI. A duty only to describe the data is coded under documentation.'),
  P('transparency_users', 'obligations', 'Transparency to users', 'Must people be told that they are dealing with AI?',
    'A duty to inform a person that they are interacting with an AI system, or that AI is used in a decision or service that concerns them. Coded "partly" when it binds only a narrow group of actors or arises only through content labelling.'),
  P('content_labelling', 'obligations', 'Labelling of AI-generated content', 'Must AI-generated or manipulated content be marked?',
    'A duty to label, watermark or otherwise mark content as generated or altered by AI, including deepfake disclosure.'),
  P('human_oversight', 'obligations', 'Human oversight', 'Must a human be able to oversee or intervene in the operation of AI?',
    'A duty to design for, or to exercise, human oversight, supervision or intervention over an AI system in operation. A person\'s right to have one decision reviewed by a human is coded under redress.'),
  P('accuracy_security', 'obligations', 'Accuracy, robustness and cybersecurity', 'Does the text set requirements for accuracy, robustness, safety or cybersecurity?',
    'Requirements on the technical performance of the AI itself: accuracy, robustness, safety or cybersecurity. The note says which of these the text covers.'),
  P('documentation_logging', 'obligations', 'Documentation and record-keeping', 'Must documentation be drawn up, or records or logs kept?',
    'A duty to draw up technical documentation or published reports about the AI, to keep records, or to retain logs. Retention periods are recorded.',
    [{ key: 'retention', label: 'Retention period', kind: 'text' }]),
  P('conformity_assessment', 'obligations', 'Conformity or prior assessment', 'Must the AI be assessed against the requirements before it is offered or used?',
    'A check, by the provider or a third party, that requirements are met before placing on the market, launch or deployment: conformity assessment, certification, verification, security assessment. A duty to endeavour is coded "partly".'),
  P('registration', 'obligations', 'Registration or filing', 'Must the AI, its provider or its algorithm be registered or filed with an authority?',
    'A duty to register or file a system, model, algorithm or provider in a database or with an authority.',
    [{ key: 'deadline', label: 'Deadline', kind: 'text' }]),
  P('post_market_monitoring', 'obligations', 'Monitoring after deployment', 'Must the AI be monitored or reviewed after it is in use?',
    'A duty to monitor, or periodically review, an AI system or model after it is placed on the market or deployed.'),
  P('incident_reporting', 'obligations', 'Serious-incident reporting', 'Must serious incidents be reported to an authority?',
    'A duty to report serious or safety incidents involving the AI to a public authority. Reporting of unlawful content alone is coded "partly". The deadline and the recipient are recorded.',
    [{ key: 'deadline', label: 'Deadline', kind: 'text' }, { key: 'recipient', label: 'Reported to', kind: 'text' }]),
  P('local_representative', 'obligations', 'Local representative', 'Must operators from abroad appoint a representative in the jurisdiction?',
    'A duty for operators without an establishment in the jurisdiction to appoint a domestic or authorised representative.'),
  // General-purpose and frontier models
  P('gpai_obligations', 'gpai', 'Obligations for general-purpose models', 'Does the text place duties on developers or providers of general-purpose, foundation, frontier or generative models as such?',
    'Obligations addressed to those who develop or provide general-purpose, foundation, frontier or generative AI models as such. Duties on people who merely use generative AI towards the public are coded under transparency or labelling.'),
  P('systemic_risk_threshold', 'gpai', 'Threshold for the most capable models', 'Is there a threshold that triggers further duties for the most capable models or the largest developers?',
    'A quantitative or qualitative threshold (training compute, revenue, users, designation by an authority) above which further duties apply. The figures are recorded as written. "Partly" when the text fixes the criterion and leaves the figure to later rules.',
    [{ key: 'compute', label: 'Compute', kind: 'text' }, { key: 'revenue', label: 'Revenue', kind: 'text' }], 'gpai_obligations'),
  // Rights and remedies
  P('right_explanation', 'rights', 'Right to an explanation', 'Can a person obtain an explanation of, or information about, a decision made with AI?',
    'A right of the person affected to an explanation of, or meaningful information about, a decision taken with AI, or a matching duty on the operator. A principle without a procedure is coded "partly".',
    [{ key: 'deadline', label: 'Deadline', kind: 'text' }]),
  P('complaint_mechanism', 'rights', 'Complaint mechanism', 'Is there a route to complain about a breach?',
    'A stated route to complain: to a public authority, or to the operator where the text requires a complaints procedure.'),
  P('redress', 'rights', 'Redress', 'What can an affected person obtain: review of a decision, a right of action, compensation?',
    'Individual remedies in the text: appeal or human review of a decision, correction, a private right of action, damages or compensation. Whether a private right of action exists is recorded as written, including when the text excludes it.',
    [{ key: 'private_right_of_action', label: 'Private right of action', kind: 'text' }]),
  // Governance and enforcement
  P('enforcement_authority', 'governance', 'Enforcement authority', 'Which body supervises and enforces the text?',
    'The public body or bodies named as responsible for supervision or enforcement. "Partly" when a body is named without powers to sanction.',
    [{ key: 'authority', label: 'Authority', kind: 'text' }]),
  P('penalties', 'governance', 'Penalties', 'What sanctions does the text state?',
    'Sanctions for breach as stated in the text. The highest amount is recorded as written, in the currency of the text, never converted; a share of turnover is recorded separately. "Partly" when the text only refers to penalties in another act.',
    [{ key: 'max_amount', label: 'Highest amount', kind: 'number' }, { key: 'min_amount', label: 'Lowest amount', kind: 'number' }, { key: 'currency', label: 'Currency', kind: 'text' }, { key: 'turnover_percent', label: 'Share of turnover (%)', kind: 'number' },
      { key: 'basis', label: 'Basis', kind: 'text' }, { key: 'type', label: 'Kind of sanction', kind: 'text' }]),
  P('sandboxes', 'governance', 'Regulatory sandbox', 'Does the text provide for a regulatory sandbox or a comparable controlled regime?',
    'A regulatory sandbox, controlled testing environment or regulatory mitigation scheme in which rules are relaxed or applied under supervision. Testing facilities without regulatory relief are not counted.'),
  P('entry_into_force', 'governance', 'Entry into force', 'When does the text enter into force?',
    'The date, or the rule that fixes the date, of entry into force. The resulting date is recorded.',
    [{ key: 'date', label: 'Date', kind: 'date' }]),
  P('application_dates', 'governance', 'Application dates by provision', 'Do parts of the text apply on other dates?',
    'Provisions that apply, lapse or are repealed on dates other than the general date of entry into force. Each date is recorded with the part it concerns.',
    [{ key: 'dates', label: 'Dates', kind: 'dates' }]),
];

/** Version 2 (1 Dec 2026, after the independent check of release 1): boundary sentences added where two values were
 *  both defensible, and the retention field holds several periods. Meanings of version 1 are otherwise unchanged. */
const ADD: Record<string, string> = {
  risk_management: ' Duties to keep information-security or management systems that are not framed as identifying, assessing and reducing risks are coded "partly".',
  human_oversight: ' A duty only to pass on instructions for human review to another operator is documentation, not oversight, and is coded "not found" here.',
  conformity_assessment: ' An assessment with no element of "before placing on the market, launch or deployment", or one imposed only by reference to other rules, is coded "partly".',
  right_explanation: ' An enforceable duty on the operator to explain to the person affected is coded "present" even where the text sets no request procedure. A duty only to adopt and carry out an explanation plan, with no duty towards the person in the individual case, is coded "partly".',
  redress: ' A collective redress route created by amending another act (for example adding the text to the list of a representative-actions law) is coded "partly".',
  penalties: ' The highest amount is the highest figure stated anywhere in the text for any violation, including breach of an order; the basis says which violation it belongs to.',
  sandboxes: ' A sandbox created in another act and supported or mandated by cross-reference is coded "partly".',
  documentation_logging: ' Each retention period is recorded with what it applies to.',
};
const V2: Provision[] = V1.map((p) => ({ ...p, definition: p.definition + (ADD[p.key] ?? ''),
  ...(p.key === 'documentation_logging' ? { structured: [{ key: 'retention', label: 'Retention periods', kind: 'list' as const }] } : {}) }));

/** Version 3 (1 Dec 2026, after the independent check of release 2): two general rules, six boundary sentences and a
 *  users field for thresholds. Meanings of version 2 are otherwise unchanged; cells coded under version 2 keep it. */
export const RULES_V3 = [
  'Who is bound. A duty addressed only to the State or government is coded "partly" with the note "binds the State, not operators"; where the State is bound as a deployer of AI systems, code the duty as for any deployer and note "applies to public bodies as deployers".',
  'Implementing instruments. For a decree, regulation or other instrument made under a parent act, a provision is "present" only where the instrument itself states the duty; where it sets only criteria, methods or procedure for a duty created by the parent act, it is coded "partly" with the note "duty in the parent act".',
];
const ADD3: Record<string, string> = {
  prohibited_practices: ' A ban on tampering with labels, watermarks or provenance data (removing, altering, forging or hiding them) is conduct around labelling, not a banned AI use: it is noted under labelling of AI-generated content and is not listed here.',
  systemic_risk_threshold: ' A threshold in numbers of users is recorded in the users field.',
  accuracy_security: ' Safeguards on the content of outputs against named harms only (for example self-harm content) are coded "partly".',
  risk_management: ' A mandatory protocol against one named harm, or the periodic review of an assessment where no standing risk programme is required, is coded "partly".',
  impact_assessment: ' An assessment of risks to privacy that weighs the effects on the persons concerned is coded here.',
  penalties: ' Statutory damages recovered by a private person are coded under redress, not here.',
};
const V3: Provision[] = V2.map((p) => ({ ...p, definition: p.definition + (ADD3[p.key] ?? ''),
  ...(p.key === 'systemic_risk_threshold' ? { structured: [...(p.structured ?? []), { key: 'users', label: 'Users', kind: 'text' as const }] } : {}) }));

// Version "3.1" (stored as version 4: versions are whole numbers in the database; `label` is how it is named) — the four
// rules decided by the lead on 1 December 2026 after the two checks of release 3 (api/data/law-provisions/
// LEAD-DECISIONS-2026-12-01.md; scratchpad/provmatrix-b3/candidates.md §2–§2a). Release 3 is coded under it.
const RULES_V31 = [
  'General laws. A general law that is relevant to AI (for example a data-protection or biometric-privacy law) is coded on what its text states for its own subject; every note starts with "General law, not AI-specific:" and says how far the rule reaches AI. A legally defined kind of automated processing counts as "partly" for the definition of AI; a definition of data does not count. Security of data is coded under data governance only. Obligations for general-purpose models are "not found" unless the text names models. Such a law carries the scope type "general_law_ai_relevant" and its figures are never compared with those of AI-specific laws without that label.',
];
const ADD31: Record<string, string> = {
  penalties: ' The lowest amount is recorded only where the text states a minimum (for example "not less than $500"). The ceiling of a lower tier, or a fixed amount per day, is not a lowest amount; it is named in the basis.',
  systemic_risk_threshold: ' Where the only threshold in the text is a number of users, the cell is "partly", with the users field filled.',
  prohibited_practices: ' A duty to take reasonable measures against a named prohibited practice or technique (for example manipulative engagement techniques) is coded "partly" here.',
  accuracy_security: ' A duty to take measures against named output content (for example self-harm or sexually explicit content, unlawful synthetic content) is coded here only, not under prohibited practices.',
};
const V31: Provision[] = V3.map((p) => ({ ...p, definition: p.definition + (ADD31[p.key] ?? '') }));

export interface Codebook { version: number; title: string; released_on: string; notes: string; provisions: Provision[];
  /** How the version is named publicly when it differs from the number ("3.1" is stored as version 4). */
  label?: string }
export const CODEBOOKS: Codebook[] = [
  { version: 1, title: 'AI Law Provision Matrix codebook', released_on: '2026-12-01',
    notes: 'First version: 31 provisions in six themes. Coded from the official text of each instrument only; implementing decrees, guidance and other laws of the same jurisdiction are outside the cell unless the coder note says otherwise.',
    provisions: V1 },
  { version: 2, title: 'AI Law Provision Matrix codebook', released_on: '2026-12-01',
    notes: '31 provisions in six themes. Coded from the official text of each instrument only; implementing decrees, guidance and other laws of the same jurisdiction are outside the cell unless the coder note says otherwise. Version 2 adds eight boundary sentences after the independent check of the first release (risk management, human oversight, conformity assessment, right to an explanation, redress, penalties, sandboxes, retention periods).',
    provisions: V2 },
  { version: 3, title: 'AI Law Provision Matrix codebook', released_on: '2026-12-01',
    notes: '31 provisions in six themes. Coded from the official text of each instrument only; implementing decrees, guidance and other laws of the same jurisdiction are outside the cell unless the coder note says otherwise. Version 2 added eight boundary sentences after the independent check of the first release. Version 3 (after the independent check of the second release) adds two general rules, six boundary sentences (prohibited practices, threshold, accuracy and security, risk management, impact assessment, penalties) and a users field for thresholds. ' + RULES_V3.join(' '),
    provisions: V3 },
  { version: 4, label: '3.1', title: 'AI Law Provision Matrix codebook', released_on: '2026-12-01',
    notes: 'Version 3.1 (stored as version 4): version 3 with the rules decided after the two checks of the third release: the lowest penalty amount only for a stated minimum; a threshold in numbers of users only is "partly"; measures against a named prohibited practice are coded under prohibited practices, measures against named output content under accuracy and security; and the convention for general laws relevant to AI. ' + RULES_V3.join(' ') + ' ' + RULES_V31.join(' '),
    provisions: V31 },
];
export const CURRENT_CODEBOOK = CODEBOOKS[CODEBOOKS.length - 1]!;
export const codebook = (version: number): Codebook | undefined => CODEBOOKS.find((c) => c.version === version);

/** Quotations are short on purpose: enough to support the cell, within the terms of the official source. */
export const QUOTE_MAX = 600;
/** A published cell older than this is shown as due for a routine re-check in the admin (never changed by itself). */
export const STALE_AFTER_DAYS = 365;
