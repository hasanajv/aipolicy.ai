// The trackers of AI Safety & Alignment (API slug ai-safety; part "Safety" of the AI Safety & Risk Observatory) and of
// the former AI Geopolitics view (API slug ai-geopolitics; its thresholds and export controls are the part "Chips and export
// controls" of the Frontier AI & Commitments Observatory, its national strategies the part "National strategies" of the AI
// Policy Pipeline Observatory; Phase 1 regrouping, 7 Dec 2026) — step 2 of the
// observatories as products (owner decisions of 1 Dec 2026: products, not databases; no repetition; maintainable; no
// garbage; organise and analyse; docs/OBSERVATORIES.md §25–§27). Definitions only: registry.ts places them in the two
// products; query.ts turns them into SQL. All public wording is DRAFT.
//
// No repetition: safety research is a VIEW of Research Publications (no copy); evaluations of named models belong to the
// AI Evaluation & Audit Database (UK AISI and NIST CAISSI are collected there), so this observatory links to it and
// has no evaluation tracker of its own; national AI strategies, action plans and agreements are records of the AI
// Law & Standards Database, linked with counts from "Related in our databases", never re-listed.
import type { VocabMap } from '../../observatory/types.js';
import type { ChartSpec, HeadlineSpec, KeyQuestion, ObservatoryProduct, TrackerDef } from './types.js';
import { inLastMonthsSql, PRECISION_RULE_TEXT } from './dates.js';
import { databaseLink } from '../../datasets/grouping.js';
import { RISK_DOMAINS } from '../../datasets/safety-frameworks/frameworks.js';
import { DEVELOPER_ALIASES } from '../../datasets/safety-commitments/instruments.js';

const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;
/** The developer under one name across instruments (written alias list of the commitments collector). */
const DEV = `CASE lower(t.developer_name) ${Object.entries(DEVELOPER_ALIASES).map(([k, v]) => `WHEN ${lit(k)} THEN ${lit(v)}`).join(' ')} ELSE t.developer_name END`;


// ------------------------------------------------------------------ AI Safety & Alignment (2.2)
const COMMITMENTS: TrackerDef = {
  observatory: 'ai-safety', key: 'commitments', label: 'Commitments vs delivery', evidence: true,
  description: 'DRAFT — Public safety commitments of AI developers, one row per developer and promise: the promise in the instrument\'s own words, its date and due date, and the evidence of delivery as a public source shows it, with that source\'s words.',
  dataset: 'safety-commitments', table: 'osc_commitments',
  scopeText: 'Every Safety Commitments item: the promises of the curated instruments (Frontier AI Safety Commitments, Seoul 2024; US voluntary commitments, 2023; EU General-Purpose AI Code of Practice, 2025).',
  view: 'table', title: `o.title`, date: `t.made_on`,
  fields: [
    { key: 'developer', label: 'Developer', sql: DEV, kind: 'text', link: 'source_url' },
    { key: 'instrument', label: 'Instrument', sql: `t.instrument`, kind: 'enum', codebook: ['safety-commitments', 'instrument'] },
    { key: 'quote', label: 'The promise, in the instrument\'s words', sql: `t.promise_quote`, kind: 'text', note: 'Quoted from the instrument.' },
    { key: 'named', label: 'Named by the source', sql: `t.named_quote`, kind: 'text' },
    { key: 'made_on', label: 'Date of the instrument', sql: `t.made_on`, kind: 'date', note: 'The date the instrument was published or the list updated — not a signature date.' },
    { key: 'made_on_basis', label: 'What this date is', sql: `t.made_on_basis`, kind: 'text' },
    { key: 'signed', label: 'Signature date', sql: `coalesce(t.signed_on, t.signed_on_note)`, kind: 'text' },
    { key: 'due_on', label: 'Due by', sql: `t.due_on`, kind: 'date', note: 'As the instrument sets it.' },
    { key: 'due_quote', label: 'Words that set the due date', sql: `t.due_quote`, kind: 'text' },
    { key: 'due_url', label: 'Source of the due date', sql: `t.due_url`, kind: 'url' },
    { key: 'delivery', label: 'Evidence of delivery', sql: `t.delivery_status`, kind: 'enum', codebook: ['safety-commitments', 'delivery_status'],
      note: 'What a public source shows, with its words. "Not yet assessed" until a person has checked; "no public evidence found" means none was found where we looked.' },
    { key: 'delivery_quote', label: 'Evidence, in its source\'s words', sql: `t.delivery_quote`, kind: 'text', link: 'delivery_url' },
    { key: 'delivery_on', label: 'Date of the evidence', sql: `t.delivery_on`, kind: 'date' },
    { key: 'delivery_on_basis', label: 'How the evidence\'s date is known', sql: `t.delivery_on_basis`, kind: 'text' },
    { key: 'delivery_url', label: 'Evidence (source)', sql: `t.delivery_url`, kind: 'url' },
    { key: 'source_url', label: 'Instrument (source)', sql: `t.promise_url`, kind: 'url' },
  ],
  columns: ['developer', 'instrument', 'quote', 'delivery', 'delivery_on'],
  filters: [{ field: 'developer', kind: 'values' }, { field: 'instrument', kind: 'enum' }, { field: 'delivery', kind: 'enum' }],
  search: [DEV, `t.promise_quote`, `t.instrument_title`, `t.delivery_quote`],
  sorts: { developer: { label: 'Developer (A–Z)', sql: `lower(${DEV})`, dir: 'asc' }, date: { label: 'Date (newest first)', sql: `t.made_on`, dir: 'desc' } },
  defaultSort: 'developer',
  notes: ['DRAFT — Each promise is quoted from its instrument; the evidence of delivery is quoted from its own public source. Nothing here is a verdict on a developer, and nothing is ranked.',
    'DRAFT — For the Seoul commitments a written rule proposes the evidence from the Safety frameworks tracker (the version in force at the Paris summit, 10 February 2025); a person decides every status.'],
  inclusion: ['DRAFT — An instrument is included when it is a public safety commitment of AI developers with an official page that lists who committed.',
    'DRAFT — One item per developer and instrument, for the promise with a public deliverable (Seoul: publish a safety framework by the summit in France; US 2023: security testing before release; EU Code: sign and adhere).',
    'DRAFT — EU Code signatories are included only when they are also named by another instrument here or have a framework in the Safety frameworks tracker (relevance threshold: developers of frontier models by our written lists).',
    'DRAFT — A candidate is created only when the promise\'s words and the developer\'s name are still on the official page.'],
  upkeep: { path: 'collector_and_manual', sources: ['int-obs-safety-commitment-pages'], load: { items: '0–5 new items a month (a new signatory or instrument); statuses re-checked when a framework is added', minutes: 20 },
    onBreak: 'A page that cannot be read, or whose quoted words changed, is noted in the collection run and shown in the admin\'s source health; nothing is created from it. The page states when the sources were last checked.',
    maintainer: 'An analyst of the observatories (admin: AI Safety & Risk Observatory → Safety → Approvals; Safety Commitments → Records), who also adds new instruments to instruments.ts.' },
};

const DOMAINS_CB = RISK_DOMAINS as unknown as VocabMap;
const FIRST = `(t.published_on = (SELECT min(f2.published_on) FROM osf_frameworks f2 JOIN obs_records o2 ON o2.id = f2.id WHERE lower(f2.developer_name) = lower(t.developer_name) AND o2.state IN ('candidate','in_review','published')))`;
const LATEST = `(t.published_on = (SELECT max(f2.published_on) FROM osf_frameworks f2 JOIN obs_records o2 ON o2.id = f2.id WHERE lower(f2.developer_name) = lower(t.developer_name) AND o2.state IN ('candidate','in_review','published')))`;
const FRAMEWORKS: TrackerDef = {
  observatory: 'ai-safety', key: 'frameworks', label: 'Safety frameworks', evidence: true,
  description: 'DRAFT — Published versions of developers\' frontier safety frameworks and policies: the version history, the date each document states, the risk domains it covers and its thresholds in its own words.',
  dataset: 'safety-frameworks', table: 'osf_frameworks', scopeText: 'Every Safety Frameworks item: one per published version whose document (or the developer\'s page) states its date.',
  view: 'table', title: `t.framework_name || ', ' || coalesce(t.version_label, '')`, date: `t.published_on`,
  fields: [
    { key: 'framework', label: 'Framework and version', sql: `t.framework_name || ', ' || coalesce(t.version_label, '')`, kind: 'text', link: 'source_url' },
    { key: 'developer', label: 'Developer', sql: `t.developer_name`, kind: 'text' },
    { key: 'date', label: 'Date', sql: `t.published_on`, kind: 'date', note: 'As the document or the developer\'s page states it; otherwise from the PDF\'s metadata (to the month) or the file name — see "How the date is known".' },
    { key: 'date_basis', label: 'How the date is known', sql: `t.date_basis`, kind: 'enum', codebook: ['safety-frameworks', 'date_basis'] },
    { key: 'date_evidence', label: 'Date evidence', sql: `t.date_evidence`, kind: 'text' },
    { key: 'domains', label: 'Risk domains covered', sql: `t.risk_domains`, kind: 'enum_list', codebook: DOMAINS_CB, note: 'By written keyword rules over the document\'s words shown below (or a person); see Sources & method.' },
    { key: 'revision', label: 'Version', sql: `CASE WHEN ${FIRST} THEN 'first' ELSE 'revision' END`, kind: 'enum',
      codebook: { first: { label: 'First version in the tracker' }, revision: { label: 'Revision' } } },
    { key: 'current', label: 'Latest in the tracker or earlier', sql: `CASE WHEN ${LATEST} THEN 'current' ELSE 'earlier' END`, kind: 'enum',
      codebook: { current: { label: 'Latest version in the tracker' }, earlier: { label: 'Earlier version' } } },
    { key: 'quote', label: 'Version and date, in the document\'s words', sql: `t.date_quote`, kind: 'text' },
    { key: 'domain_quotes', label: 'The document\'s words naming its risk domains', sql: `t.domain_quotes`, kind: 'list' },
    { key: 'thresholds', label: 'Thresholds as stated (excerpts)', sql: `t.thresholds_stated`, kind: 'list', note: 'Verbatim excerpts; read the document for the full text.' },
    { key: 'not_read', label: 'Document not read', sql: `t.not_read_note`, kind: 'text' },
    { key: 'source_url', label: 'Document', sql: `coalesce(CASE WHEN t.not_read_note IS NOT NULL THEN t.landing_url END, t.document_url)`, kind: 'url' },
    { key: 'landing_url', label: 'Developer\'s page', sql: `t.landing_url`, kind: 'url' },
  ],
  columns: ['framework', 'developer', 'date', 'domains', 'revision'],
  filters: [{ field: 'developer', kind: 'values' }, { field: 'domains', kind: 'enum_list' }, { field: 'current', kind: 'enum' }],
  search: [`t.framework_name`, `t.developer_name`, `array_to_string(t.thresholds_stated, ' ')`],
  sorts: { date: { label: 'Date (newest first)', sql: `t.published_on`, dir: 'desc' }, developer: { label: 'Developer (A–Z)', sql: `lower(t.developer_name)`, dir: 'asc' } },
  defaultSort: 'date',
  notes: ['DRAFT — Coverage, checked 1 December 2026: the developers that agreed to the Frontier AI Safety Commitments and those in METR\'s public list of frontier safety policies, each version whose document or the developer\'s own page states a date (Anthropic: every version on its policy page). "Latest" and "first" mean latest and first in the tracker.',
    'DRAFT — A framework is shown as its developer writes it. aipolicy does not assess whether it is adequate or followed, and never ranks frameworks.',
    'DRAFT — Risk domains are read from the document\'s own words by written keyword rules; a domain not coded is not necessarily absent from the document.'],
  feed: { kind: 'framework_or_policy', label: 'Framework or policy', quote: 't.date_quote' },
  inclusion: ['DRAFT — A developer\'s own published framework or policy for severe or catastrophic risks from frontier AI (not a general AI-principles page).',
    'DRAFT — One item per version whose document, or the developer\'s own page, states its date; undated documents are listed for a person, not queued.',
    'DRAFT — A candidate is created only when every quoted word is still in the document.'],
  upkeep: { path: 'collector_and_manual', sources: ['int-obs-safety-framework-documents'], load: { items: '1–3 new versions a month', minutes: 30 },
    onBreak: 'A document that cannot be read, or whose words changed (usually a new version), is noted in the collection run and the admin\'s source health; a person adds the new version to frameworks.ts. The page states when the sources were last checked.',
    maintainer: 'An analyst of the observatories (admin: AI Safety & Risk Observatory → Safety → Approvals; Safety Frameworks → Records).' },
};

export const SAFETY_TOPICS = ['alignment', 'safety_research', 'interpretability', 'robustness', 'evaluation_methods', 'model_evaluations', 'evaluations_and_audits', 'control_oversight', 'human_supervision', 'agentic_risks'];
/** Relevance threshold of the safety view (owner rule "no garbage"; measured 1 Dec 2026: the topic rules alone kept 159 papers
 *  of which about a third were about safety on a manual check of 25; with this written title rule 41 remain, most of them on
 *  AI safety). Whole words, any case, in the paper's own title. */
export const SAFETY_TITLE_RULE = String.raw`\m(AI safety|safety|alignment|aligned|misalign\w*|interpretab\w*|mechanistic|red[- ]?team\w*|jailbreak\w*|adversarial|oversight|deceptive|sabotage|reward hacking|dangerous capabilit\w*|guardrails?|harmful|unfaithful|activation patching|backdoor\w*|corrigib\w*|evals?|robustness)\M`;
/** Safety research: a VIEW of Research Publications (the same records as AI Research Intelligence; nothing is copied). */
export function safetyResearch(papers: TrackerDef): TrackerDef {
  const arr = `ARRAY[${SAFETY_TOPICS.map(lit).join(',')}]::text[]`;
  return {
    ...papers, observatory: 'ai-safety', key: 'research', label: 'Safety research',
    description: 'DRAFT — Research publications on AI alignment, interpretability, robustness, evaluation, oversight and agentic risks: the papers of the Research Publications record type with one of these topics. The same records as AI Research Intelligence — nothing is copied.',
    scope: `t.topics && ${arr} AND o.title ~* ${lit(SAFETY_TITLE_RULE)}`, scopeText: 'Research Publications items with at least one safety topic (alignment, safety research, interpretability, robustness, evaluation methods, model evaluations, evaluations and audits, control and oversight, human supervision, agentic risks) by the written keyword rules of the topic taxonomy, AND a safety term in their own title (the written relevance rule shown in Sources & method).',
    fields: papers.fields.map((f) => (f.key === 'topics' ? { ...f, label: 'Safety topics', sql: `ARRAY(SELECT x FROM unnest(t.topics) x WHERE x = ANY(${arr}))` } : f)),
    filters: papers.filters.filter((f) => f.field !== 'open_access'),
    feed: undefined, compare: undefined,
    // a linked view (owner decision of 1 Dec 2026): the papers open in the Research Publications database with the safety topics
    database: papers.database ? { ...papers.database, params: { topics: SAFETY_TOPICS.join(',') } } : undefined,
    notes: ['DRAFT — A view of the Research Publications record type: the same papers appear in AI Research Intelligence. Inclusion follows written keyword rules; it says nothing about a paper\'s quality.', 'DRAFT — A preprint is not peer-reviewed as such.'],
    inclusion: ['DRAFT — A paper is in this view when the taxonomy\'s written keyword rules give it at least one of the safety topics; "responsible AI" alone is not enough.',
      'DRAFT — Relevance threshold: its own title also names a safety term (AI safety, alignment, misalignment, interpretability, mechanistic, red-teaming, jailbreak, adversarial, oversight, deceptive, sabotage, reward hacking, dangerous capabilities, guardrails, harmful, unfaithful, activation patching, backdoors, corrigibility, evals, robustness).'],
    upkeep: { path: 'monthly_collector', sources: ['int-openalex-api', 'int-arxiv-rss'], load: { items: 'reviewed in Research Publications (no separate review)', minutes: 0 },
      onBreak: 'As for Research Publications: the admin\'s source health shows a failed collection; the page states when the sources were last checked.',
      maintainer: 'The Research Publications reviewers (admin: Research → AI Research Intelligence (tool) → Approvals).' },
  };
}

const SAFETY_CHARTS: ChartSpec[] = [
  { id: 'commitments_matrix', label: 'Commitments and the public evidence of delivery, by developer', kind: 'matrix', tracker: 'commitments', group: 'developer', column: 'instrument', series: 'delivery',
    rule: 'DRAFT — One row per developer, one column per instrument; each cell shows the developer\'s promise under that instrument by its evidence of delivery (done; done after the stated date; partial; no public evidence found; not yet due; not yet assessed). Rows with public evidence of delivery first, then the other stated states; rows not yet assessed last; alphabetical within each group (an A–Z order is one click away). Not a score and not a ranking: a status says what a public source shows.' },
  { id: 'commitments_by_status', label: 'Commitments by instrument and evidence of delivery', kind: 'bars', tracker: 'commitments', group: 'instrument', series: 'delivery', top: 8,
    rule: 'DRAFT — Number of promises in the tracker per instrument, split by the evidence of delivery. A count of what the tracker holds, not of every promise made.' },
  { id: 'domains_matrix', label: 'Risk domains named by each developer\'s latest framework version in the tracker', kind: 'matrix', tracker: 'frameworks', group: 'developer', column: 'domains', latest: true, where: `cardinality(t.risk_domains) > 0`,
    rule: 'DRAFT — One row per developer (its latest version in the tracker), one column per risk domain; a filled cell means the document\'s quoted words name the domain (written keyword rules). An empty cell is not proof that the document ignores the domain. Developers whose latest version could not be read, or names no domain in the quoted words, are left out. Never a score.' },
  { id: 'domains_all_versions', label: 'Risk domains across every framework version', kind: 'bars', tracker: 'frameworks', group: 'domains', series: 'current', top: 8,
    rule: 'DRAFT — Number of framework versions in the tracker whose quoted words name each risk domain, split into each developer\'s latest version and earlier versions. A count of documents, not of risk.' },
  { id: 'framework_timeline', label: 'Framework versions over time, by developer', kind: 'dots', tracker: 'frameworks', group: 'developer', series: 'revision', months: 48,
    rule: 'DRAFT — Each published version is one dot at the date its document states, on its developer\'s row: the first version in the tracker, then each revision. Versions whose date is given only as a month sit at the middle of the month.' },
];
const SAFETY_HEADLINES: HeadlineSpec[] = [
  { id: 'seoul_done', label: 'Seoul signatories with a framework by the Paris summit', tracker: 'commitments', kind: 'share', tile: false, scope: `t.instrument = 'seoul_frontier_2024'`, where: `t.delivery_status = 'done'`,
    basis: 'DRAFT — Of the organisations that agreed to the Frontier AI Safety Commitments (Seoul, 2024), those whose framework version in force on 10 February 2025 is in the tracker, with its date and words.' },
  { id: 'commitments', label: 'Promises tracked', tracker: 'commitments', kind: 'count', basis: 'DRAFT — Promises of the curated instruments, one per developer and instrument.' },
  { id: 'developers', label: 'Developers with a published framework', tracker: 'frameworks', kind: 'distinct', field: 'developer', basis: 'DRAFT — Developers with at least one dated framework version in the tracker.' },
  { id: 'versions', label: 'Framework versions', tracker: 'frameworks', kind: 'count', basis: 'DRAFT — Dated versions, each with its document and words.' },
  { id: 'papers', label: 'Safety research papers', tracker: 'research', kind: 'count', basis: 'DRAFT — Research Publications items with a safety topic and a safety term in their title (a view; the same records as AI Research Intelligence).' },
];
const SAFETY_QUESTIONS: KeyQuestion[] = [
  { id: 'delivery', question: 'DRAFT — Which developers\' safety commitments have public evidence of delivery?', charts: ['commitments_by_status'], headlines: ['seoul_done'],
    method: 'DRAFT — The matrix that opens the page shows every developer and instrument. Each promise is matched to public evidence by a written rule (Seoul: the developer\'s framework version in force on 10 February 2025, from the Safety frameworks tracker) or by a person; the matrix shows the status the source supports. Counts, never scores.' },
  { id: 'domains', question: 'DRAFT — Which risk domains do the developers\' latest framework versions in the tracker name?', charts: ['domains_matrix'],
    method: 'DRAFT — The latest version of each developer\'s framework in the tracker; a domain is marked when the document\'s quoted words match its written keyword rule.' },
  { id: 'revisions', question: 'DRAFT — How often are safety frameworks revised, and by whom?', charts: ['framework_timeline'],
    method: 'DRAFT — Every dated version is a dot at the date its document states; the first version in the tracker is marked apart from revisions.' },
];

// ------------------------------------------------------------------ the former AI Geopolitics view (API slug ai-geopolitics)
// Shown since 7 Dec 2026 as the part "Chips and export controls" of the Frontier AI & Commitments Observatory (THRESHOLDS,
// EXPORT_CONTROLS, their charts, figures and questions) and the part "National strategies" of the AI Policy Pipeline
// Observatory (the national-strategies link below). Its agreements, investments and own developments fit neither: stored,
// not shown publicly, listed for the owner (docs/PHASE1-HIDDEN-GEOPOLITICS.md).
export const JURISDICTIONS: VocabMap = {
  EU: { label: 'European Union' }, US: { label: 'United States' }, CN: { label: 'China' }, GB: { label: 'United Kingdom' }, JP: { label: 'Japan' }, KR: { label: 'South Korea' },
  NL: { label: 'Netherlands' }, DE: { label: 'Germany' }, FR: { label: 'France' }, CA: { label: 'Canada' }, BR: { label: 'Brazil' }, IN: { label: 'India' }, TW: { label: 'Taiwan' },
  SG: { label: 'Singapore' }, AE: { label: 'United Arab Emirates' }, SA: { label: 'Saudi Arabia' }, AU: { label: 'Australia' }, IT: { label: 'Italy' }, ES: { label: 'Spain' },
};
const LS_URL = `CASE WHEN EXISTS (SELECT 1 FROM intel_records x WHERE x.id::text = t.ls_record_id AND x.state = 'published' AND x.deleted_at IS NULL) THEN '/intelligence-hub/record/?id=' || t.ls_record_id END`;
const common = (extra: TrackerDef['fields']): TrackerDef['fields'] => [
  { key: 'jurisdiction', label: 'Jurisdiction', sql: `t.jurisdiction`, kind: 'enum', codebook: JURISDICTIONS },
  { key: 'status', label: 'Status', sql: `t.status`, kind: 'enum', codebook: ['strategic-measures', 'status'] },
  { key: 'status_quote', label: 'Words stating the status', sql: `t.status_quote`, kind: 'text' },
  { key: 'status_url', label: 'Source of the status', sql: `t.status_url`, kind: 'url' },
  { key: 'instrument', label: 'Instrument', sql: `t.instrument_title`, kind: 'text' },
  { key: 'issuer', label: 'Issued by', sql: `t.issuing_body`, kind: 'text' },
  { key: 'quote', label: 'In the source\'s words', sql: `t.source_quote`, kind: 'text' },
  { key: 'evidence_status', label: 'Evidence status', sql: `t.evidence_status`, kind: 'enum', codebook: ['strategic-measures', 'evidence_status'] },
  { key: 'source_url', label: 'Source', sql: `t.source_url`, kind: 'url' },
  { key: 'ls_url', label: 'In our Law & Standards Database', sql: LS_URL, kind: 'url', note: 'A link to the database record of the instrument; nothing is copied.' },
  ...extra,
];
const GEO_UPKEEP_PAGES = { path: 'collector_and_manual' as const, sources: ['int-obs-geopolitics-official-pages'],
  onBreak: 'A page that cannot be read, or whose quoted words changed, is noted in the collection run and the admin\'s source health; nothing is created from it. The page states when the sources were last checked.',
  maintainer: 'An analyst of the observatories (admin: AI Policy Pipeline Observatory → Geopolitics records → Approvals; Strategic Measures → Records), who adds new entries to curated.ts.' };

// The dividing rule (owner, 1 Dec 2026; migration 355): thresholds in law and export controls are GOVERNANCE INSTRUMENTS. They
// live in the AI Law & Standards Database — thresholds as values of the AI Law Provision Matrix's threshold provision
// (lpm_threshold_values), export controls and chip measures as Law & Standards records (subtypes export_control,
// chip_policy) — and are reviewed there. These two trackers are VIEWS over that database (obsv_ls_thresholds,
// obsv_ls_export_controls): every row links to its database record; nothing is stored in the observatory.
const LS_REC = `CASE WHEN t.record_id IS NOT NULL AND EXISTS (SELECT 1 FROM intel_records x WHERE x.id = t.record_id AND x.state = 'published' AND x.deleted_at IS NULL) THEN '/intelligence-hub/record/?id=' || t.record_id::text END`;
const VIEW_EVIDENCE = `CASE WHEN o.state = 'published' THEN 'verified' ELSE 'official_unverified' END`;
const LS_UPKEEP = { path: 'collector_and_manual' as const,
  onBreak: 'A source that cannot be read, or whose quoted words changed, is noted in the collection run and the admin\'s source health; nothing is created from it. The page states when the sources were last checked.',
  maintainer: 'The Law & Standards reviewers: thresholds in Law & Standards → Provision Matrix → Threshold values; export controls in Law & Standards → Verification queue (new record candidates).' };
const THRESHOLDS: TrackerDef = {
  observatory: 'ai-geopolitics', key: 'thresholds', label: 'Compute & capability thresholds in law', evidence: true, fromView: true, evidenceSql: VIEW_EVIDENCE,
  description: 'DRAFT — Thresholds written in law, regulation, executive orders or official guidance that trigger obligations — training compute, computing capacity, users, revenue — with the value as written, what it triggers, the article and the status. A view of the AI Law & Standards Database (the threshold provision of the AI Law Provision Matrix): each row links to the instrument\'s record.',
  dataset: 'law-and-standards', target: 'law-thresholds', table: 'obsv_ls_thresholds', scopeText: 'Threshold values of the AI Law Provision Matrix (provision "threshold for the most capable models"), attached to Law & Standards records; shown publicly once a person published the value and its record.',
  view: 'table', title: `o.title`, date: `coalesce(t.event_date, t.effective_date)`,
  fields: [
    { key: 'threshold', label: 'Threshold (as written)', sql: `t.value_text`, kind: 'text', link: 'source_url' },
    { key: 'jurisdiction', label: 'Jurisdiction', sql: `t.jurisdiction`, kind: 'enum', codebook: JURISDICTIONS },
    { key: 'unit', label: 'Unit', sql: `t.unit`, kind: 'enum', codebook: ['strategic-measures', 'threshold_unit'] },
    { key: 'power', label: 'Power of ten', sql: `t.value_log10`, kind: 'number', note: 'The value as a power of ten (10^25 → 25), so that thresholds can be placed on one scale.' },
    { key: 'article', label: 'Article', sql: `t.article`, kind: 'text' },
    { key: 'instrument', label: 'Instrument', sql: `t.instrument_title`, kind: 'text' },
    { key: 'triggers', label: 'What it triggers', sql: `t.triggers`, kind: 'text', note: 'Our short description; the instrument\'s own words are quoted.' },
    { key: 'status', label: 'Status', sql: `t.status`, kind: 'enum', codebook: ['strategic-measures', 'status'] },
    { key: 'status_quote', label: 'Words stating the status', sql: `t.status_quote`, kind: 'text' },
    { key: 'status_url', label: 'Source of the status', sql: `t.status_url`, kind: 'url' },
    { key: 'standing', label: 'Standing', sql: `CASE WHEN t.status IN ('revoked','rescinded') THEN 'withdrawn' WHEN t.status = 'guidance' THEN 'guidance' WHEN t.status IS NULL THEN NULL ELSE 'applies' END`, kind: 'enum',
      codebook: { applies: { label: 'In force or applying', definition: 'In force, adopted, or applying from a stated date.' }, guidance: { label: 'Guidance (not binding)' }, withdrawn: { label: 'Revoked or rescinded', definition: 'A source states that it was revoked or rescinded.' } } },
    { key: 'date', label: 'Date', sql: `t.event_date`, kind: 'date' },
    { key: 'effective', label: 'Applies from', sql: `t.effective_date`, kind: 'date' },
    { key: 'quote', label: 'In the instrument\'s words', sql: `t.quote`, kind: 'text' },
    { key: 'source_url', label: 'Source', sql: `t.source_url`, kind: 'url' },
    { key: 'ls_url', label: 'Record in the Law & Standards Database', sql: LS_REC, kind: 'url', note: 'Where this threshold is kept and reviewed; the observatory stores nothing of its own.' },
  ],
  columns: ['threshold', 'jurisdiction', 'unit', 'article', 'status'],
  filters: [{ field: 'jurisdiction', kind: 'enum' }, { field: 'unit', kind: 'enum' }, { field: 'status', kind: 'enum' }],
  search: [`t.value_text`, `t.article`, `t.instrument_title`, `t.quote`],
  sorts: { jurisdiction: { label: 'Jurisdiction (A–Z)', sql: `t.jurisdiction`, dir: 'asc' }, date: { label: 'Date (newest first)', sql: `coalesce(t.event_date, t.effective_date)`, dir: 'desc' } },
  defaultSort: 'jurisdiction',
  notes: ['DRAFT — A view of the AI Law & Standards Database: each threshold is a value of the AI Law Provision Matrix\'s threshold provision, attached to its instrument\'s record, and reviewed there.',
    'DRAFT — Values and articles as the instrument or its authority writes them; a revoked or rescinded threshold stays with the source that says so. Thresholds in different units are not comparable.'],
  inclusion: ['DRAFT — A number written in a law, regulation, executive order or official guidance that triggers obligations or a legal presumption, quoted from the instrument or its issuing authority.',
    'DRAFT — Its status (in force, applies from, guidance, revoked, rescinded) only with the words of a source that states it.'],
  upkeep: { ...LS_UPKEEP, sources: ['int-obs-geopolitics-official-pages'], load: { items: '0–2 a month (new laws, amendments, status changes)', minutes: 20 } },
};

const EXPORT_CONTROLS: TrackerDef = {
  observatory: 'ai-geopolitics', key: 'export_controls', label: 'Export controls & chip policy', evidence: true, fromView: true, evidenceSql: VIEW_EVIDENCE,
  description: 'DRAFT — Export-control rules and entity listings affecting AI chips and chip-making equipment, and chip subsidies and industrial-policy acts. A view of the AI Law & Standards Database (record types "export-control rule or listing" and "chip subsidy or industrial-policy act"): each row links to its record.',
  dataset: 'law-and-standards', table: 'obsv_ls_export_controls', scopeText: 'Law & Standards records of the subtypes export_control and chip_policy (and their candidates in the Law & Standards intake); shown publicly once a person published the record.',
  view: 'table', title: `o.title`, date: `t.event_date`,
  fields: [
    { key: 'measure', label: 'Measure', sql: `t.instrument_title`, kind: 'text', link: 'source_url' },
    { key: 'jurisdiction', label: 'Jurisdiction', sql: `t.country`, kind: 'enum', codebook: JURISDICTIONS },
    { key: 'type', label: 'Type', sql: `coalesce(t.measure_type, CASE t.subtype WHEN 'chip_policy' THEN 'subsidy_industrial' ELSE 'export_rule' END)`, kind: 'enum', codebook: ['strategic-measures', 'measure_type'] },
    { key: 'date', label: 'Date', sql: `t.event_date`, kind: 'date', note: 'Publication or announcement date.' },
    { key: 'effective', label: 'Takes effect', sql: `t.effective_date`, kind: 'date' },
    { key: 'status', label: 'Status (Law & Standards)', sql: `t.status`, kind: 'text' },
    { key: 'fr', label: 'Official reference', sql: `t.gazette_ref`, kind: 'text' },
    { key: 'quote', label: 'In the source\'s words', sql: `t.quote`, kind: 'text' },
    { key: 'evidence_status', label: 'Evidence status', sql: `'official_record'`, kind: 'enum', codebook: ['strategic-measures', 'evidence_status'] },
    { key: 'source_url', label: 'Source', sql: `t.source_url`, kind: 'url' },
    { key: 'ls_url', label: 'Record in the Law & Standards Database', sql: LS_REC, kind: 'url', note: 'Where this measure is kept and reviewed; the observatory stores nothing of its own.' },
  ],
  columns: ['measure', 'jurisdiction', 'type', 'date', 'status'],
  filters: [{ field: 'jurisdiction', kind: 'enum' }, { field: 'type', kind: 'enum' }],
  search: [`t.instrument_title`, `t.quote`, `t.gazette_ref`],
  sorts: { date: { label: 'Date (newest first)', sql: `t.event_date`, dir: 'desc' }, jurisdiction: { label: 'Jurisdiction (A–Z)', sql: `t.country`, dir: 'asc' } },
  defaultSort: 'date',
  notes: ['DRAFT — A view of the AI Law & Standards Database. US rules come from the Federal Register\'s own data by a written rule; their words are the Federal Register\'s abstract. Japan\'s and China\'s official notices could not be read automatically (see Sources & method).',
    'DRAFT — A list of measures, not an assessment of their effect.'],
  feed: { kind: 'framework_or_policy', label: 'Export control or chip policy', quote: 't.quote' },
  inclusion: ['DRAFT — US: a BIS final or interim final rule whose title or abstract names advanced computing, AI, semiconductors, integrated circuits, supercomputers, data centres or model weights; entity listings only when their own abstract does.',
    'DRAFT — Excluded by rule: procedural notices (public briefings, access procedures, documents that only extend a comment period or correct a rule, meeting notices) and unrelated controls (missile, nuclear).',
    'DRAFT — Other jurisdictions: a national export-control measure on AI chips or chip-making equipment, or a chip subsidy or industrial-policy act, from the government\'s own site.'],
  upkeep: { ...LS_UPKEEP, sources: ['us-federal-register-bis', 'int-obs-geopolitics-official-pages'], load: { items: '1–4 a month (mostly US rules)', minutes: 30 } },
};

const SYMBOL: Record<string, string> = { EUR: '€', USD: 'US$', CAD: 'C$', BRL: 'R$', GBP: '£', JPY: '¥', KRW: '₩', INR: '₹', CNY: 'CN¥' };
/** The amount as a normalised figure in its own currency ("R$ 23 billion"); the source's own words stay in amount_stated. */
const AMOUNT = `(CASE t.currency ${Object.entries(SYMBOL).map(([k, v]) => `WHEN ${lit(k)} THEN ${lit(v)}`).join(' ')} ELSE t.currency END) || ' ' ||
  CASE WHEN t.amount_value >= 1e12 THEN rtrim(to_char(t.amount_value / 1e12, 'FM999990.99'), '.') || ' trillion' WHEN t.amount_value >= 1e9 THEN rtrim(to_char(t.amount_value / 1e9, 'FM999990.99'), '.') || ' billion'
       WHEN t.amount_value >= 1e6 THEN rtrim(to_char(t.amount_value / 1e6, 'FM999990.99'), '.') || ' million' ELSE to_char(t.amount_value, 'FM999G999G990') END`;
/** Public AI investments: kept in the data model, the collector and the admin (Strategic Measures workspace), but NOT on the
 *  public page until the tracker holds at least 10 items from at least 6 jurisdictions (lead decision of 1 Dec 2026, "no
 *  garbage"): then add INVESTMENTS, its chart and its question back to geopoliticsProduct() — one line each. */
export const INVESTMENTS_PUBLIC_RULE = { minItems: 10, minJurisdictions: 6 };
export const INVESTMENTS: TrackerDef = {
  observatory: 'ai-geopolitics', key: 'investments', label: 'Public AI investments', evidence: true,
  description: 'DRAFT — Government-announced AI investments: the amount and currency exactly as stated, the purpose and the date, from the government\'s own source. Amounts are never converted and never added up across currencies.',
  dataset: 'strategic-measures', table: 'ogm_measures', scope: `t.track = 'investment'`, scopeText: 'Strategic Measures items of the track "investment".',
  view: 'table', title: `o.title`, date: `t.event_date`,
  fields: common([
    { key: 'amount', label: 'Amount', sql: AMOUNT, kind: 'text', link: 'source_url', note: 'The figure in its own currency (never converted); the source\'s own words are below.' },
    { key: 'amount_stated', label: 'Amount in the source\'s words', sql: `t.amount_text`, kind: 'text' },
    { key: 'value', label: 'Amount in figures (own currency, not converted)', sql: `t.amount_value::float8`, kind: 'number' },
    { key: 'currency', label: 'Currency', sql: `t.currency`, kind: 'enum', codebook: { EUR: { label: 'Euro (EUR)' }, USD: { label: 'US dollar (USD)' }, CAD: { label: 'Canadian dollar (CAD)' }, BRL: { label: 'Brazilian real (BRL)' },
      GBP: { label: 'Pound sterling (GBP)' }, JPY: { label: 'Yen (JPY)' }, KRW: { label: 'Won (KRW)' }, INR: { label: 'Indian rupee (INR)' }, CNY: { label: 'Yuan (CNY)' } } },
    { key: 'type', label: 'Type', sql: `t.measure_type`, kind: 'enum', codebook: ['strategic-measures', 'measure_type'] },
    { key: 'purpose', label: 'Purpose (as stated)', sql: `t.purpose`, kind: 'text' },
    { key: 'date', label: 'Date', sql: `t.event_date`, kind: 'date' },
  ]),
  columns: ['amount', 'jurisdiction', 'type', 'date'],
  filters: [{ field: 'jurisdiction', kind: 'enum' }, { field: 'currency', kind: 'enum' }],
  search: [`t.amount_text`, `t.purpose`, `t.instrument_title`],
  sorts: { date: { label: 'Date (newest first)', sql: `t.event_date`, dir: 'desc' }, jurisdiction: { label: 'Jurisdiction (A–Z)', sql: `t.jurisdiction`, dir: 'asc' } },
  defaultSort: 'date',
  notes: ['DRAFT — Amounts as the government states them, in their own currency: never converted, never added up across currencies, never ranked. "To mobilise" (public and private money) is kept apart from public spending.',
    'DRAFT — A point-in-time collection from official pages, kept by hand: see Sources & method for when it was last checked.'],
  feed: { kind: 'strategy_or_investment', label: 'Public AI investment', quote: 't.source_quote' },
  inclusion: ['DRAFT — A public AI investment the government itself announces with an amount; budgets of national strategies are included only with the strategy\'s own announcement and linked to its Law & Standards record.'],
  upkeep: { ...GEO_UPKEEP_PAGES, path: 'manual_admin', load: { items: '0–3 a month', minutes: 20 }, pointInTime: { asOf: '2026-12-01', reviewAfterDays: 90 } },
};

const GEO_CHARTS: ChartSpec[] = [
  { id: 'threshold_scale', label: 'Where legal thresholds sit: one scale per unit', kind: 'scale', tracker: 'thresholds', group: 'unit', value: 'power', series: 'standing',
    note: 'DRAFT — The European Union and the United States only, so far. California (SB 53), New York (RAISE Act) and South Korea (AI Basic Act) are to be added by a person: their official texts block automated reading.',
    rule: 'DRAFT — Each threshold is one mark at its value on a scale of powers of ten, on the row of its unit (training compute and computing capacity are not comparable and never share a row), coloured by whether it applies, is guidance, or was revoked or rescinded, as its source states. Not a ranking of jurisdictions.' },
  { id: 'thresholds_status', label: 'Thresholds by jurisdiction and status', kind: 'matrix', tracker: 'thresholds', group: 'jurisdiction', column: 'status',
    rule: 'DRAFT — Number of thresholds in the tracker for each jurisdiction (rows, A–Z) and status (columns). A count of what the tracker holds.' },
  { id: 'export_timeline', label: 'Export-control and chip measures over time, by jurisdiction', kind: 'dots', tracker: 'export_controls', group: 'jurisdiction', series: 'type', months: 51,
    rule: 'DRAFT — Each measure is one dot at its publication or announcement date, on the row of its jurisdiction, coloured by its type. US rules from the Federal Register by written rule; other jurisdictions from their official pages.' },
  { id: 'export_by_type', label: 'Export-control and chip measures by type and jurisdiction', kind: 'bars', tracker: 'export_controls', group: 'type', series: 'jurisdiction', top: 8,
    rule: 'DRAFT — Number of measures in the tracker per type, split by jurisdiction. A count of what the sources hold, not of every measure in force.' },
  { id: 'export_last_12', label: 'Export-control and chip measures of the last 12 months, by type', kind: 'stacked', tracker: 'export_controls', series: 'type', months: 12,
    rule: 'DRAFT — Number of measures per month of their publication or announcement date over the last 12 months, by type. A count of what the official sources hold, not of every measure.' },
];
/** The investments chart, shown once the tracker passes INVESTMENTS_PUBLIC_RULE. */
export const INVESTMENTS_CHART: ChartSpec =
  { id: 'investments_by_currency', label: 'Public AI investments as stated, one panel per currency', kind: 'amounts', tracker: 'investments', group: 'currency', value: 'value', series: 'type',
    rule: 'DRAFT — Each announcement is one bar at its amount, in a panel of its own currency, in date order. Never converted, never added up across currencies, never ranked.' };
const GEO_HEADLINES: HeadlineSpec[] = [
  { id: 'thresholds', label: 'Legal compute thresholds', tracker: 'thresholds', kind: 'count', basis: 'DRAFT — Thresholds quoted from the instrument or its issuing authority, with their article.' },
  { id: 'thresholds_live', label: 'In force or applying', tracker: 'thresholds', kind: 'share', tile: false, where: `t.status IN ('in_force','applies_from')`, basis: 'DRAFT — Thresholds whose status a source states as in force or applying from a date (not revoked, rescinded or guidance).' },
  { id: 'measures', label: 'Export-control & chip measures', tracker: 'export_controls', kind: 'count', basis: 'DRAFT — US rules from the Federal Register by written rule, and measures of other jurisdictions from their official pages.' },
  { id: 'jurisdictions', label: 'Jurisdictions with export-control or chip measures, over all dates', tracker: 'export_controls', kind: 'distinct', field: 'jurisdiction', tile: false, basis: 'DRAFT — Distinct jurisdictions among all the measures in the tracker, whatever their date (official sources the platform can read; see Sources & method).' },
  { id: 'measures_12m', label: 'Measures of the last 12 months', tracker: 'export_controls', kind: 'count', tile: false, where: inLastMonthsSql(`t.event_date`, 12),
    basis: `DRAFT — Export-control and chip measures dated in the last 12 months up to today. ${PRECISION_RULE_TEXT}` },
];
const GEO_QUESTIONS: KeyQuestion[] = [
  { id: 'thresholds', question: 'DRAFT — Where do legal compute thresholds sit relative to each other, and which still apply?', charts: ['thresholds_status'], headlines: ['thresholds_live'],
    method: 'DRAFT — The scale that opens the page places each threshold at its value on a power-of-ten scale, one row per unit; status as its source states it. Units are never mixed.' },
  { id: 'export_controls', question: 'DRAFT — Which jurisdictions added export controls or chip measures, and when?', charts: ['export_timeline'], headlines: ['jurisdictions'],
    method: 'DRAFT — Every measure dated as its official source dates it; US rules by the written Federal Register rule, other jurisdictions from their official pages.' },
  { id: 'last_12', question: 'DRAFT — Which export-control and chip measures were added in the last 12 months, and of what kind?', charts: ['export_last_12'], headlines: ['measures_12m'],
    method: 'DRAFT — Measures dated in the last 12 months by their official source, counted per month and type; US rules by the written Federal Register rule.' },
];

export function safetyProduct(papers: TrackerDef): ObservatoryProduct {
  return { key: 'ai-safety', stage: 'active', tagline: 'DRAFT — Which safety commitments AI developers made and what public evidence shows of their delivery, how their safety frameworks change, and what safety research is published.',
    trackers: [COMMITMENTS, FRAMEWORKS, safetyResearch(papers)], charts: SAFETY_CHARTS, headlines: SAFETY_HEADLINES, leadChart: 'commitments_matrix', planned: [], questions: SAFETY_QUESTIONS,
    feedKinds: ['framework_or_policy', 'evaluation', 'research_milestone'],
    related: ([['evaluations', 'AI System Evaluation & Audit Database', '/evaluations/'], ['standards-implementation', 'Standards Implementation Tracker', '/standards-implementation/'],
      ['law-and-standards', 'Global AI Law & Standards Database', '/intelligence-hub/law-and-standards/']] as const).map(([dataset, label, href]) => ({ dataset, ...databaseLink(dataset, { label, href }) })) };
}
export function geopoliticsProduct(): ObservatoryProduct {
  return { key: 'ai-geopolitics', stage: 'active', tagline: 'DRAFT — How states compete and cooperate on AI: the thresholds their laws set and their export controls and chip policy.',
    trackers: [THRESHOLDS, EXPORT_CONTROLS], charts: GEO_CHARTS, headlines: GEO_HEADLINES,   /* INVESTMENTS: not public until INVESTMENTS_PUBLIC_RULE is met */ leadChart: 'threshold_scale', planned: [], questions: GEO_QUESTIONS,
    feedKinds: ['strategy_or_investment', 'framework_or_policy'],
    // Owner decision 7 Dec 2026 (docs/PHASE1-HIDDEN-GEOPOLITICS.md): the international agreements are shown in the AI Policy
    // Pipeline Observatory as this link and its count. They stay records of the AI Law & Standards Database.
    related: [{ dataset: 'law-and-standards', label: 'National AI strategies and action plans (AI Law & Standards Database)', href: '/intelligence-hub/policies/', where: `x.kind = 'policy' AND x.subtype IN ('national_ai_strategy','action_plan')` },
      { dataset: 'law-and-standards', label: 'International agreements and declarations (AI Law & Standards Database)', href: '/intelligence-hub/international/', where: `x.kind = 'agreement'` },
      { dataset: 'law-and-standards', ...databaseLink('law-and-standards', { label: 'Global AI Law & Standards Database', href: '/intelligence-hub/law-and-standards/' }) }] };
}
