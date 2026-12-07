// The registry of observatory trackers (docs/OBSERVATORIES.md §3). Keyed by the API slugs, which stay (frontier-ai, ai-safety,
// ai-risk, ai-geopolitics, ai-socioeconomic, ai-research); since the Phase 1 regrouping (7 Dec 2026) each is shown in one of
// the four observatories or in Research & Analysis (datasets/grouping.ts), and public names and addresses are the new ones.
// Stage 1 (1 Dec 2026): Frontier AI & Models and AI Research Intelligence were built; the other four are "in build" with their planned trackers named, and step 2 adds their
// definitions here (plus a collector per new record type). All public wording is DRAFT.
//
// Rules every definition keeps: an item is the observatory's OWN record (AI Models, Research Publications, Observatory
// Developments on the shared scaffold), never a database record; what a source states is shown "as stated" with its
// source; sorts are by date, name or title — never by a benchmark, a count or a score.
import type { VocabMap } from '../../observatory/types.js';
import type { ObservatoryKey } from '../taxonomy.js';
import type { ChartSpec, HeadlineSpec, KeyQuestion, ObservatoryProduct, TrackerDef } from './types.js';
import { geopoliticsProduct, safetyProduct } from './safety-geopolitics.js';
import { databaseLink, researchPlaceOf } from '../../datasets/grouping.js';
import { riskProduct, socioeconomicProduct } from './risk-socioeconomic.js';
import { rpDateSql, inLastMonthsSql, inMonthsBeforeSql, fromTodaySql, PRECISION_RULE_TEXT } from './dates.js';
import { DISCLOSURE_ITEMS, DISCLOSURE_STATE, EVAL_DOMAINS, DISCLOSED_SQL, COMPUTE_STATE, disclosureState } from '../../datasets/ai-models/disclosure.js';
import { POLICY_TOPICS } from '../../datasets/research-publications/relevance.js';
import { mappedName } from '../../datasets/ai-models/sources.js';
/** The developer as one name per company (DEVELOPER_NAME_MAP). */
const DEV = mappedName('t.developer_name');
const ACTORS = `ARRAY(SELECT ${mappedName('a')} FROM unnest(t.actors) a)`;

const SRC_TITLE = `(SELECT x.title FROM obs_sources x WHERE x.record_id = o.id AND coalesce(x.source_type, '') <> 'model_repository' ORDER BY x.position LIMIT 1)`;   // the source's own title (a repository's listing title is ours, not the source's words)
const SRC_URL = `(SELECT x.url FROM obs_sources x WHERE x.record_id = o.id ORDER BY (x.role = 'establishes_status') DESC, x.position LIMIT 1)`;
const SRC_DATE = `(SELECT x.date::text FROM obs_sources x WHERE x.record_id = o.id AND x.date IS NOT NULL ORDER BY x.position LIMIT 1)`;
/** The date of a model release as the tracker shows it: the developer's announcement, else the first source's date. Every
 *  figure and chart of the releases uses this one expression (methodology audit C5: a release without an announcement date
 *  used to be in no 12-month population although the tracker showed it with a date). */
const MODEL_DATE = `coalesce(t.announced_on, ${SRC_DATE})`;
/** The first source's own words (its quote, else its title as listed) — "In the developer's words". */
const SRC_QUOTE = `(SELECT coalesce(x.quote, x.title) FROM obs_sources x WHERE x.record_id = o.id AND (x.quote IS NOT NULL OR coalesce(x.source_type, '') <> 'model_repository') ORDER BY x.position LIMIT 1)`;

/** Modalities codebook (labels as AI Models defines them; codes enforced by aim_modalities_known, migration 290). */
export const MODALITY_LABELS: VocabMap = {
  text: { label: 'Text' }, code: { label: 'Code' }, image: { label: 'Images' }, audio: { label: 'Audio' }, speech: { label: 'Speech' }, video: { label: 'Video' },
  '3d': { label: '3D' }, robotics_action: { label: 'Robot actions' }, embedding: { label: 'Embeddings' }, other: { label: 'Other' },
};
const STATED = 'As stated by the developer or its official repository; not independently verified by aipolicy.';

// ------------------------------------------------------------------ Frontier AI & Models (2.1)
const MODELS: TrackerDef = {
  observatory: 'frontier-ai', key: 'models', label: 'Model tracker', evidence: true,
  description: 'DRAFT — AI models as their developers announce and publish them: developer, date, open or closed weights, modalities, licence, and the capabilities and benchmark results the developer states. Never ranked.',
  dataset: 'ai-models', table: 'aim_models', scopeText: 'Every AI Models record: models announced in the developers\' official newsrooms or published in their official Hugging Face organisations.',
  view: 'table', title: `coalesce(t.model_name, o.title)`, date: `coalesce(t.announced_on, ${SRC_DATE})`,
  dateBasis: `CASE WHEN t.announced_on IS NOT NULL THEN coalesce(t.announced_basis, 'announcement') WHEN ${SRC_DATE} IS NOT NULL THEN 'first_source' END`,
  fields: [
    { key: 'model', label: 'Model', sql: `coalesce(t.model_name, o.title)`, kind: 'text', link: 'source_url' },
    { key: 'developer', label: 'Developer', sql: DEV, kind: 'text' },
    { key: 'date', label: 'Date', sql: `coalesce(t.announced_on, ${SRC_DATE})`, kind: 'date', note: 'The developer\'s first public announcement; where none could be found, the creation date of its official repository, marked "repository created".' },
    { key: 'weights', label: 'Weights', sql: `t.weights_access`, kind: 'enum', codebook: ['ai-models', 'weights_access'] },
    { key: 'modalities', label: 'Modalities', sql: `t.modalities`, kind: 'enum_list', codebook: MODALITY_LABELS, note: STATED },
    { key: 'licence', label: 'Licence', sql: `t.licence_stated`, kind: 'text', note: 'As the developer names it.' },
    { key: 'parameters', label: 'Parameters', sql: `t.parameters_stated`, kind: 'text', note: STATED },
    { key: 'capabilities', label: 'Stated capabilities', sql: `t.capabilities_stated`, kind: 'text', note: STATED },
    { key: 'benchmarks', label: 'Benchmark results', sql: `t.benchmark_results`, kind: 'list', note: 'Benchmark — setting — result, exactly as stated; results under different settings are not comparable. Never combined into a score or ranked.' },
    { key: 'benchmarks_by', label: 'Results stated by', sql: `t.benchmarks_stated_by`, kind: 'enum', codebook: ['ai-models', 'benchmarks_stated_by'] },
    { key: 'model_card', label: 'Model card', sql: `t.model_card_url`, kind: 'url' },
    { key: 'source_url', label: 'Source', sql: SRC_URL, kind: 'url' },
    { key: 'source_title', label: 'Source title', sql: SRC_TITLE, kind: 'text' },
    { key: 'quote', label: 'In the developer\'s words', sql: SRC_QUOTE, kind: 'text', note: 'Quoted from the developer\'s own page or model card, word for word.' },
  ],
  columns: ['model', 'developer', 'date', 'weights', 'licence'],
  filters: [{ field: 'developer', kind: 'values' }, { field: 'weights', kind: 'enum' }, { field: 'modalities', kind: 'enum_list' }],
  search: [`coalesce(t.model_name, o.title)`, DEV, `t.licence_stated`],
  sorts: { date: { label: 'Date (newest first)', sql: `coalesce(t.announced_on, ${SRC_DATE})`, dir: 'desc' }, developer: { label: 'Developer (A–Z)', sql: `lower(${DEV})`, dir: 'asc' },
    model: { label: 'Model (A–Z)', sql: `lower(coalesce(t.model_name, o.title))`, dir: 'asc' } },
  defaultSort: 'date',
  notes: ['DRAFT — Capabilities and benchmark results are shown as the developer states them, with the source; aipolicy does not test models.',
    'DRAFT — Never ranked: the order is by date, developer or name. Results measured under different settings are not comparable.'],
  feed: { kind: 'model_release', label: 'Model release', quote: 'first_source_title' },
  inclusion: [
    'DRAFT — A significant release: a new model, or a new version number, announced by its developer on its own newsroom, blog, release notes or model card, or published in its official Hugging Face organisation (a written list of accounts).',
    'DRAFT — Not separate releases: fine-tunes and derivatives of another developer\'s or the developer\'s own earlier model (as the card or post says); size or format variants of a release already tracked; weights re-published for a model released before the window; availability, price or API changes; dated checkpoints, quantisations, adapters, drafts, rerankers and embedding models.',
    'DRAFT — A preview or experimental version counts only as the first announcement of a new version with no later release of that version tracked (one entry, earliest date). A variant (Vision, Reasoning, Translate, Omni, Flash …) counts only when announced as a distinct new model in its own launch post.',
    'DRAFT — The date is the developer\'s first public announcement; the creation date of the official repository is used only when no dated announcement exists, and is marked "repository created".',
    'DRAFT — A newsroom post qualifies only when its title names a model family of the written list; a person decides and rejects anything else.',
  ],
  upkeep: { path: 'monthly_collector', sources: ['int-huggingface-hub-models', 'openai', 'anthropic', 'google-deepmind', 'google-ai', 'meta-ai', 'microsoft-ai', 'mistral', 'qwen', 'deepseek', 'xai', 'cohere', 'aleph-alpha', 'nvidia', 'apple-ml', 'ibm', 'aws-ml'],
    load: { items: 'about 10–25 candidates a month after the significant-release rule', minutes: 60 },
    onBreak: 'A source that fails is shown in the admin\'s source health and in the collection runs of the Trackers tab; the page states the date of the last successful collection. Releases missed while a source is down are found by the next run (45-day window) or added by hand.',
    maintainer: 'Frontier AI reviewer — admin: Observatories › Frontier AI & Models › Trackers (review list) and Approvals' },
  compare: { max: 4, fields: ['developer', 'date', 'weights', 'modalities', 'licence', 'parameters', 'capabilities', 'benchmarks', 'benchmarks_by', 'model_card'],
    note: 'DRAFT — Side by side as each developer states it. The table does not say which model is better: results under different settings are not comparable.' },
};

const COMPUTE: TrackerDef = {
  observatory: 'frontier-ai', key: 'compute', label: 'Compute & infrastructure', evidence: true,
  description: 'DRAFT — Announcements about chips, accelerators, data centres, supercomputers and compute capacity, from the companies\' own newsrooms, each with the announcement\'s own words.',
  dataset: 'observatory-developments', table: 'obd_developments', scope: `t.observatory = 'frontier-ai' AND t.kind = 'compute_infrastructure'`,
  scopeText: 'Developments of the Frontier AI & Commitments Observatory of the kind "compute & infrastructure".',
  view: 'table', title: `o.title`, date: `t.event_date`,
  fields: [
    { key: 'actor', label: 'Company', sql: `array_to_string(${ACTORS}, '; ')`, kind: 'text' },
    { key: 'quote', label: 'In the company\'s words', sql: `t.source_quote`, kind: 'text', link: 'source_url', note: 'Quoted from the announcement.' },
    { key: 'date', label: 'Date', sql: `t.event_date`, kind: 'date' },
    { key: 'evidence_status', label: 'Evidence status', sql: `t.evidence_status`, kind: 'enum', codebook: ['observatory-developments', 'evidence_status'] },
    { key: 'source_url', label: 'Source', sql: `t.source_url`, kind: 'url' },
    { key: 'publisher', label: 'Publisher', sql: `t.source_publisher`, kind: 'text' },
  ],
  columns: ['quote', 'actor', 'date', 'evidence_status'],
  filters: [{ field: 'actor', kind: 'values' }, { field: 'evidence_status', kind: 'enum' }],
  search: [`t.source_quote`, `array_to_string(${ACTORS}, ' ')`, `o.title`],
  sorts: { date: { label: 'Date (newest first)', sql: `t.event_date`, dir: 'desc' }, actor: { label: 'Company (A–Z)', sql: `lower(array_to_string(${ACTORS}, ' '))`, dir: 'asc' } },
  defaultSort: 'date',
  notes: ['DRAFT — An announcement by the company itself: what it says it builds or buys, not independently verified.'],
  inclusion: ['DRAFT — An announcement by the company itself, on its own newsroom, of chips, accelerators, data centres, supercomputers or compute capacity (the post\'s title matches the written compute rule; a person decides).',
    'DRAFT — Not included: explainers, opinion pieces, letters, sustainability features and customer stories.'],
  upkeep: { path: 'monthly_collector', sources: ['nvidia', 'openai', 'anthropic', 'google-deepmind', 'google-ai', 'microsoft-ai', 'meta-ai', 'aws-ml', 'ibm', 'mistral', 'apple-ml'],
    load: { items: 'about 5–15 candidates a month', minutes: 30 },
    onBreak: 'A newsroom that fails is shown in the admin\'s source health; the page states the date of the last successful collection. A missed announcement is added by hand from the company\'s page.',
    maintainer: 'Frontier AI reviewer — admin: Observatories › Frontier AI & Models › Trackers (Compute & infrastructure)' },
};

const DISCLOSURES: TrackerDef = {
  observatory: 'frontier-ai', key: 'disclosures', label: 'Model disclosure', evidence: true,
  description: 'DRAFT — For each major model release, what its developer published and where: a model or system card, the training compute, safety evaluation results, external or government testing, the safety framework it refers to, the licence and the legal regimes it names. Facts with their sources — no score, no ranking.',
  dataset: 'ai-models', table: 'aim_models', scope: `t.disclosure_checked_on IS NOT NULL`,
  scopeText: 'AI Models items whose disclosure a person (or the verified backfill) has checked in the developer\'s own materials.',
  view: 'table', title: `coalesce(t.model_name, o.title)`, date: `coalesce(t.announced_on, ${SRC_DATE})`,
  fields: [
    { key: 'model', label: 'Model', sql: `coalesce(t.model_name, o.title)`, kind: 'text', link: 'card_url' },
    { key: 'developer', label: 'Developer', sql: DEV, kind: 'text' },
    { key: 'date', label: 'Released', sql: `coalesce(t.announced_on, ${SRC_DATE})`, kind: 'date' },
    { key: 'card', label: 'Model or system card', sql: disclosureState(`t.model_card_url IS NOT NULL`), kind: 'enum', codebook: DISCLOSURE_STATE },
    { key: 'card_url', label: 'Model or system card (link)', sql: `t.model_card_url`, kind: 'url' },
    { key: 'compute', label: 'Training compute', sql: COMPUTE_STATE, kind: 'enum', codebook: DISCLOSURE_STATE },
    { key: 'compute_text', label: 'Training compute (as stated)', sql: `t.compute_stated`, kind: 'text', link: 'compute_url', note: 'The developer\'s words, quoted.' },
    { key: 'compute_url', label: 'Source of the training compute', sql: `t.compute_source_url`, kind: 'url' },
    { key: 'evals', label: 'Safety evaluation results', sql: disclosureState(`t.evals_stated IS NOT NULL`), kind: 'enum', codebook: DISCLOSURE_STATE },
    { key: 'eval_domains', label: 'Evaluation domains (as stated)', sql: `t.evals_domains`, kind: 'enum_list', codebook: EVAL_DOMAINS },
    { key: 'evals_text', label: 'Safety evaluation results (as stated)', sql: `t.evals_stated`, kind: 'text', link: 'evals_url', note: 'The developer\'s words, quoted; results as the developer reports them, not independently verified.' },
    { key: 'evals_url', label: 'Source of the evaluation results', sql: `t.evals_source_url`, kind: 'url' },
    { key: 'external', label: 'External or government testing', sql: disclosureState(`t.external_testing_stated IS NOT NULL`), kind: 'enum', codebook: DISCLOSURE_STATE },
    { key: 'external_text', label: 'External or government testing (as stated)', sql: `t.external_testing_stated`, kind: 'text', link: 'external_url', note: 'As the developer states it.' },
    { key: 'external_url', label: 'Source of the external testing', sql: `t.external_testing_source_url`, kind: 'url' },
    { key: 'framework', label: 'Safety framework referenced', sql: disclosureState(`t.framework_stated IS NOT NULL`), kind: 'enum', codebook: DISCLOSURE_STATE },
    { key: 'framework_text', label: 'Safety framework (as stated)', sql: `t.framework_stated`, kind: 'text', link: 'framework_url' },
    { key: 'framework_url', label: 'Source of the framework reference', sql: `t.framework_source_url`, kind: 'url' },
    { key: 'licence', label: 'Licence', sql: `t.licence_stated`, kind: 'text', note: 'As the developer names it.' },
    { key: 'legal', label: 'Legal regimes named', sql: disclosureState(`t.legal_regimes_stated IS NOT NULL`), kind: 'enum', codebook: DISCLOSURE_STATE },
    { key: 'legal_text', label: 'Legal regimes (as stated)', sql: `t.legal_regimes_stated`, kind: 'text', link: 'legal_url', note: 'As the developer states it; not a legal assessment by aipolicy.' },
    { key: 'legal_url', label: 'Source of the legal regimes', sql: `t.legal_regimes_source_url`, kind: 'url' },
    { key: 'checked', label: 'Checked on', sql: `t.disclosure_checked_on`, kind: 'date', note: '"Not found" means not found in the developer\'s published materials we checked, as of this date.' },
    { key: 'materials', label: 'Materials checked', sql: `t.disclosure_materials`, kind: 'list' },
    { key: 'unread', label: 'Linked but not read', sql: `t.disclosure_unread`, kind: 'list', note: 'For example a PDF larger than the collector\'s size limit: an item may be stated there.' },
    { key: 'disclosed', label: 'Items published', sql: DISCLOSED_SQL, kind: 'enum_list', codebook: DISCLOSURE_ITEMS },
    { key: 'source_url', label: 'Source', sql: SRC_URL, kind: 'url' },
  ],
  columns: ['model', 'developer', 'card', 'compute', 'evals', 'external', 'framework', 'licence', 'legal'],
  filters: [{ field: 'developer', kind: 'values' }, { field: 'disclosed', kind: 'enum_list' }],
  search: [`coalesce(t.model_name, o.title)`, DEV],
  sorts: { date: { label: 'Released (newest first)', sql: `coalesce(t.announced_on, ${SRC_DATE})`, dir: 'desc' }, developer: { label: 'Developer (A–Z)', sql: `lower(${DEV})`, dir: 'asc' },
    model: { label: 'Model (A–Z)', sql: `lower(coalesce(t.model_name, o.title))`, dir: 'asc' } },
  defaultSort: 'date',
  notes: ['DRAFT — Facts, each with its source and the developer\'s own words. No score, no ranking and no total: publishing an item says nothing about its quality.',
    'DRAFT — "Not found" means not found in the developer\'s published materials we checked, as of the date shown; the materials read are listed in each row\'s details.'],
  inclusion: ['DRAFT — Major model releases of the model tracker whose disclosure has been checked (first release: by an independent AI check against the developer\'s official materials; later additions: by a person): at least the latest flagship release of each developer in the tracker; more as they are checked.'],
  upkeep: { path: 'collector_and_manual', sources: ['the model tracker\'s sources (each new model candidate carries the disclosure checklist)', 'the developers\' model cards, system cards and safety reports'],
    load: { items: 'about 5–15 frontier releases a month', minutes: 120 },
    onBreak: 'Nothing is collected for this tracker by itself: a model approved without the check simply does not appear here. The admin lists approved models whose disclosure is not yet checked (checklist item "Disclosure items checked").',
    maintainer: 'Frontier AI reviewer — admin: AI Models record › Disclosure fields, filled while approving the model' },
};

const DEVELOPERS: TrackerDef = {
  ...MODELS, key: 'developers', label: 'Developer profiles', view: 'profiles',
  description: 'DRAFT — One profile per developer (its canonical entity in the aipolicy knowledge graph): its models in the tracker over time, with open or closed weights as stated. In alphabetical order.',
  profile: { entity: `coalesce(t.developer_entity_id, 'name:' || lower(${DEV}))`, name: DEV, country: `o.country`, identifier: 'huggingface:org', itemsLabel: 'models',
    note: 'DRAFT — A profile lists what the tracker holds for the developer; it is not an assessment of the developer.' },
  columns: ['model', 'date', 'weights', 'modalities'], filters: [], compare: undefined, feed: undefined,
  sorts: { name: { label: 'Developer (A–Z)', sql: `lower(${DEV})`, dir: 'asc' } }, defaultSort: 'name',
  notes: ['DRAFT — Developers in alphabetical order; never ranked by the number of models.'],
};

const FRONTIER_CHARTS: ChartSpec[] = [
  { id: 'capability_timeline', label: 'Model releases over time, by developer', kind: 'dots', tracker: 'models', group: 'developer', series: 'weights', months: 25,
    rule: 'DRAFT — Each model release is one dot at its date (the developer\'s announcement, or the date of its official repository), on the row of its developer, coloured by whether the weights are published as stated. Open a dot for the model. Not a ranking.' },
  { id: 'models_by_month', label: 'Openness over time: model releases per month, by weights', kind: 'stacked', tracker: 'models', series: 'weights', months: 25,
    rule: 'DRAFT — Number of model releases in the tracker per month of their date, split by whether the developer publishes the weights (as stated in the announcement or by the official repository). "Not stated" means no source we hold states that the weights are published. A count of what the tracker holds, not of all models released.' },
  { id: 'models_by_developer', label: 'Model releases by developer and weights', kind: 'bars', tracker: 'models', group: 'developer', series: 'weights', top: 14,
    rule: 'DRAFT — Number of model releases the tracker holds for each developer, split by whether the weights are published as stated. A count of what the registered sources announced — not a measure of a developer\'s importance and not a ranking of models.' },
  { id: 'disclosure_matrix', label: 'What developers disclose: items published, by developer', kind: 'matrix', tracker: 'disclosures', group: 'developer', column: 'disclosed',
    rule: 'DRAFT — For each developer, how many of its checked model releases have each item published (model card, training compute, safety evaluation results, external testing, safety framework, legal regimes), out of its releases checked. Counts per item — never added up into a score, never ranked.' },
  { id: 'eval_domains', label: 'Safety evaluation results: the domains developers name', kind: 'bars', tracker: 'disclosures', group: 'eval_domains',
    rule: 'DRAFT — Number of checked model releases whose published safety evaluation results name each domain (biology and chemistry, cybersecurity, autonomy), as the developer states it. A release can name several domains.' },
  { id: 'open_licences', label: 'Licences of the releases with open weights', kind: 'bars', tracker: 'models', group: 'licence', top: 10, where: `t.weights_access = 'open_weights'`,
    rule: 'DRAFT — Number of model releases with published weights under each licence, as the developer or its repository names it (identifiers as written; "other" is the repository\'s own word for a custom licence).' },
  { id: 'compute_by_month', label: 'Compute & infrastructure announcements, by month', kind: 'columns', tracker: 'compute', months: 13,
    coverage: true,
    rule: 'DRAFT — Number of compute and infrastructure announcements in the tracker per month of the announcement. The months the tracker covers are computed from its items and shown with the chart.' },
];

// ------------------------------------------------------------------ AI Research Intelligence (2.6)
/** Research Publications is a DATABASE (owner decision of 1 Dec 2026, "databases vs observatories"): the observatory counts
 *  its records by written rules and opens the database with the same filter; it never lists the papers itself. */
export const RESEARCH_PUBLICATIONS_DB = { dataset: 'research-publications', label: 'Research Publications', href: researchPlaceOf('research-publications')?.page ?? '/research/library/' };
const PAPERS: TrackerDef = {
  observatory: 'ai-research', key: 'papers', label: 'Research Publications (database)', evidence: true, database: RESEARCH_PUBLICATIONS_DB,
  description: 'DRAFT — The papers are records of the Research Publications database. The observatory counts them by topic, institution and month and opens the database with the same filter; it does not list them.',
  dataset: 'research-publications', table: 'rp_publications', scopeText: 'Every Research Publications record (found through OpenAlex and the arXiv listings by written topic queries and keyword rules).',
  view: 'link', title: `o.title`, date: rpDateSql(),   // a year-only date shows as the year (dates.ts)
  fields: [
    { key: 'title', label: 'Title', sql: `o.title`, kind: 'text', link: 'url' },
    { key: 'authors', label: 'Authors', sql: `t.authors`, kind: 'list' },
    { key: 'venue', label: 'Venue', sql: `t.venue`, kind: 'text' },
    { key: 'date', label: 'Published', sql: rpDateSql(), kind: 'date' },
    { key: 'type', label: 'Type', sql: `t.publication_type`, kind: 'enum', codebook: ['research-publications', 'publication_type'] },
    { key: 'open_access', label: 'Open access', sql: `t.open_access`, kind: 'enum', codebook: ['research-publications', 'open_access'] },
    { key: 'topics', label: 'Topics', sql: `t.topics`, kind: 'enum_list', codebook: 'topics', note: 'By written keyword rules (or a person); see Sources & method.' },
    { key: 'policy_topics', label: 'AI-policy topics', sql: `ARRAY(SELECT x FROM unnest(t.topics) x WHERE x = ANY(ARRAY[${POLICY_TOPICS.map((x) => `'${x}'`).join(',')}]::text[]))`, kind: 'enum_list', codebook: 'topics',
      note: 'The topics that describe AI-policy research (the charts count these only); by written keyword rules or a person.' },
    { key: 'affiliations', label: 'Affiliations (as given)', sql: `t.affiliations`, kind: 'list' },
    { key: 'doi', label: 'DOI', sql: `t.doi`, kind: 'text' },
    { key: 'arxiv', label: 'arXiv', sql: `t.arxiv_id`, kind: 'text' },
    { key: 'abstract', label: 'Abstract (as published; only where its licence allows reuse)', sql: `t.abstract`, kind: 'text' },
    { key: 'abstract_licence', label: 'Licence of the abstract', sql: `t.abstract_licence`, kind: 'text' },
    { key: 'institutions', label: 'Institutions (by ROR identifier)', sql: `ARRAY(SELECT e.name FROM ent_entities e WHERE e.id = ANY(t.institution_entity_ids) AND e.status <> 'rejected' ORDER BY e.name)`, kind: 'list' },
    { key: 'preprint', label: 'Preprint or not', sql: `CASE WHEN t.publication_type = 'preprint' THEN 'preprint' ELSE 'other' END`, kind: 'enum',
      codebook: { preprint: { label: 'Preprints', definition: 'Not peer-reviewed as such.' }, other: { label: 'Other publications' } } },
    { key: 'url', label: 'Address', sql: `coalesce(t.landing_url, CASE WHEN t.doi IS NOT NULL THEN 'https://doi.org/' || t.doi END, CASE WHEN t.arxiv_id IS NOT NULL THEN 'https://arxiv.org/abs/' || t.arxiv_id END)`, kind: 'url' },
  ],
  columns: ['title', 'authors', 'venue', 'date', 'type', 'topics'],
  filters: [{ field: 'type', kind: 'enum' }, { field: 'open_access', kind: 'enum' }, { field: 'topics', kind: 'enum_list' }],
  search: [`o.title`, `array_to_string(t.authors, ' ')`, `t.venue`, `array_to_string(t.affiliations, ' ')`],
  sorts: { date: { label: 'Published (newest first)', sql: `t.published_on`, dir: 'desc' }, title: { label: 'Title (A–Z)', sql: `lower(o.title)`, dir: 'asc' }, venue: { label: 'Venue (A–Z)', sql: `lower(t.venue)`, dir: 'asc' } },
  defaultSort: 'date',
  notes: ['DRAFT — Inclusion follows written topic queries; it says nothing about a paper\'s quality or importance. No citation counts.',
    'DRAFT — A preprint is not peer-reviewed as such.'],
  badges: [{ sql: `t.publication_type = 'preprint'`, label: 'Preprint', note: 'Not peer-reviewed as such.' }],
  inclusion: ['DRAFT — AI-policy relevance rule v2: a paper in English that names AI (in its title or abstract) and is about AI policy — a policy term in its title, or at least two different policy terms in the abstract of a paper whose title names AI. Words with technical meanings (risk, bias, policy, safety, transparent, explainable) do not count on their own.',
    'DRAFT — Found by written OpenAlex queries and the arXiv listings of cs.AI, cs.CL, cs.CY, cs.LG; a person confirms each paper. Papers in other languages wait for a person (the rules are written in English).'],
  upkeep: { path: 'monthly_collector', sources: ['int-openalex-api', 'int-arxiv-rss'],
    load: { items: 'about 60–120 candidates a month after the relevance rule', minutes: 90 },
    onBreak: 'OpenAlex answers "too many requests" with a wait and one retry; the queries already answered are kept. A failed source shows in the admin\'s source health; the page states the date of the last collection.',
    maintainer: 'AI Research reviewer — admin: Observatories › AI Research Intelligence › Trackers (review list)' },
};


const CONFERENCES: TrackerDef = {
  observatory: 'ai-research', key: 'conferences', label: 'Conference calendar', evidence: true,
  description: 'DRAFT — Major AI and AI-policy conferences from a small curated list, with the dates and place their official page states. Checked against the official page every month.',
  dataset: 'observatory-developments', table: 'obd_developments', scope: `t.observatory = 'ai-research' AND t.kind = 'conference'`,
  scopeText: 'Developments of AI Research Intelligence of the kind "conference" (the curated list).',
  view: 'calendar', title: `o.title`, date: `t.event_date`,
  fields: [
    { key: 'name', label: 'Conference', sql: `o.title`, kind: 'text', link: 'official_url' },
    { key: 'date', label: 'Starts', sql: `t.event_date`, kind: 'date' },
    { key: 'end_date', label: 'Ends', sql: `t.end_date`, kind: 'date' },
    { key: 'location', label: 'Place', sql: `t.location`, kind: 'text' },
    { key: 'organiser', label: 'Organiser', sql: `array_to_string(t.actors, '; ')`, kind: 'text' },
    { key: 'quote', label: 'Official page says', sql: `t.source_quote`, kind: 'text', note: 'The dates line as the official page shows it.' },
    { key: 'official_url', label: 'Official page', sql: `coalesce(t.official_url, t.source_url)`, kind: 'url' },
    { key: 'evidence_status', label: 'Evidence status', sql: `t.evidence_status`, kind: 'enum', codebook: ['observatory-developments', 'evidence_status'] },
  ],
  columns: ['name', 'date', 'end_date', 'location', 'quote'],
  filters: [],
  search: [`o.title`, `t.location`],
  sorts: { date: { label: 'Date (soonest first)', sql: `t.event_date`, dir: 'asc' } }, defaultSort: 'date',
  notes: ['DRAFT — Dates and place as the organiser\'s official page states them; dates can change. A small curated list, not every conference.'],
  inclusion: ['DRAFT — A curated list of major AI and AI-policy conferences (conferences.ts); a conference is listed when its official page states its dates.'],
  upkeep: { path: 'collector_and_manual', sources: ['int-observatory-conference-pages (each conference\'s official page)'], load: { items: 'about 1–3 a month', minutes: 15 },
    onBreak: 'When the dates line is no longer on the official page word for word, the collection notes it and a person updates the entry (conferences.ts); nothing is guessed.',
    maintainer: 'AI Research reviewer — the curated list in the code (conferences.ts), approvals in the admin' },
};

const RESEARCH_CHARTS: ChartSpec[] = [
  { id: 'papers_by_topic', label: 'AI-policy research in the tracker, by topic', kind: 'bars', tracker: 'papers', group: 'policy_topics', series: 'preprint', top: 12, link: { href: RESEARCH_PUBLICATIONS_DB.href, label: 'Open in Research Publications', param: 'topics' },
    rule: 'DRAFT — Number of papers per AI-policy topic (a paper can have several; by written keyword rules), split into preprints and other publications. Counts of what the tracker holds — not citations, not importance.' },
  { id: 'topic_trends', label: 'Topic trends: papers per month, by AI-policy topic', kind: 'multiples', tracker: 'papers', series: 'policy_topics', months: 12, link: { href: RESEARCH_PUBLICATIONS_DB.href, label: 'Open in Research Publications', param: 'topics', period: true },
    rule: 'DRAFT — Number of papers in the tracker per month of publication, for each AI-policy topic (a paper can have several topics). One shared scale. A count of what the tracker holds; not citations, not importance.' },
  { id: 'institutions_by_topic', label: 'Which institutions publish on which topics', kind: 'matrix', tracker: 'papers', group: 'institutions', column: 'policy_topics', top: 12, topColumns: 8, link: { href: RESEARCH_PUBLICATIONS_DB.href, label: 'Open in Research Publications', param: 'institution', columnParam: 'topics' },
    rule: 'DRAFT — For the 12 institutions (matched by ROR identifier) named in the most papers\' affiliations, the number of their papers on each of the 8 AI-policy topics with most papers (every topic can be opened in Research Publications). A count of what our written queries found — not a measure of an institution\'s output or quality.' },
  { id: 'preprints_by_month', label: 'Papers per month: preprints and other publications', kind: 'stacked', tracker: 'papers', series: 'preprint', months: 12, link: { href: RESEARCH_PUBLICATIONS_DB.href, label: 'Open in Research Publications', period: true },
    rule: 'DRAFT — Number of papers in the tracker per month of publication, split into preprints (not peer-reviewed as such) and every other type of publication.' },
  { id: 'open_access_by_month', label: 'Papers per month, by open access', kind: 'stacked', tracker: 'papers', series: 'open_access', months: 12, link: { href: RESEARCH_PUBLICATIONS_DB.href, label: 'Open in Research Publications', period: true },
    rule: 'DRAFT — Number of papers in the tracker per month of publication, split by whether the publication is open access as its index states it.' },
];


const FRONTIER_HEADLINES: HeadlineSpec[] = [
  { id: 'models', label: 'Model releases tracked', tracker: 'models', kind: 'count', basis: 'DRAFT — Significant releases announced on a developer\'s own newsroom or published in its official Hugging Face organisation (the written inclusion rule).' },
  { id: 'developers', label: 'Developers', tracker: 'models', kind: 'distinct', field: 'developer', basis: 'DRAFT — Distinct developers among the releases tracked.' },
  { id: 'disclosures', label: 'Releases with disclosure checked', tracker: 'disclosures', kind: 'count', basis: 'DRAFT — Releases whose developer\'s published materials have been checked for the disclosure items. The releases of the first release were checked by an independent AI check against the developer\'s official materials, not read one by one by a person; later additions are checked by a person.' },
  { id: 'compute', label: 'Compute & infrastructure announcements', tracker: 'compute', kind: 'count', basis: 'DRAFT — Announcements of the companies\' own newsrooms (the written compute rule).' },
  // the figures that answer the key questions (not repeated as tiles)
  { id: 'open', label: 'With open weights', tracker: 'models', kind: 'share', where: `t.weights_access = 'open_weights'`, basis: 'DRAFT — Releases whose weights are published, as the developer\'s repository or announcement states.' },
  { id: 'open_recent', label: 'Open weights, releases of the last 12 months', tracker: 'models', kind: 'share', where: `t.weights_access = 'open_weights'`, tile: false,
    scope: inLastMonthsSql(MODEL_DATE, 12), basis: `DRAFT — Of the releases dated in the last 12 months up to today (the release date the tracker shows: the announcement, else the first source's date), those whose weights are published as stated. ${PRECISION_RULE_TEXT}` },
  { id: 'open_before', label: 'Open weights, releases of the 12 months before', tracker: 'models', kind: 'share', where: `t.weights_access = 'open_weights'`, tile: false,
    scope: inMonthsBeforeSql(MODEL_DATE, 12), basis: `DRAFT — Of the releases dated in the 12 months before those (from 24 months ago up to, not including, 12 months ago), those whose weights are published as stated. ${PRECISION_RULE_TEXT} A release is in one of the two periods, never in both.` },
  { id: 'open_developers', label: 'Developers with at least one open-weight release', tracker: 'models', kind: 'distinct', field: 'developer', where: `t.weights_access = 'open_weights'`, tile: false,
    basis: 'DRAFT — Distinct developers with at least one release whose weights are published, out of all developers tracked.' },
  { id: 'evals_published', label: 'Checked releases with safety evaluation results published', tracker: 'disclosures', kind: 'share', where: `t.evals_stated IS NOT NULL`, tile: false,
    basis: 'DRAFT — Of the releases checked, those whose developer published safety or dangerous-capability evaluation results (as stated).' },
  { id: 'external_tested', label: 'Checked releases with external or government testing stated', tracker: 'disclosures', kind: 'share', where: `t.external_testing_stated IS NOT NULL`, tile: false,
    basis: 'DRAFT — Of the releases checked, those whose developer states external or government testing before deployment.' },
  { id: 'compute_actors', label: 'Companies announcing compute & infrastructure', tracker: 'compute', kind: 'distinct', field: 'actor', tile: false, basis: 'DRAFT — Distinct companies among the announcements tracked.' },
];

const FRONTIER_QUESTIONS: KeyQuestion[] = [
  { id: 'openness_over_time', question: 'DRAFT — How has openness changed over time?', charts: ['models_by_month'], headlines: ['open_recent', 'open_before'],
    method: 'DRAFT — Releases per month split by whether the developer publishes the weights, as stated. Counts of the releases tracked (the written inclusion rule), not of every model released.' },
  { id: 'openness_by_developer', question: 'DRAFT — Which developers publish open weights, and which do not state it?', charts: ['models_by_developer'], headlines: ['open_developers'],
    method: 'DRAFT — Releases per developer, split by weights as stated. "Not stated" is not "closed": no source we hold states that the weights are published.' },
  { id: 'compute_buildout', question: 'DRAFT — Who is announcing compute and infrastructure, and when?', charts: ['compute_by_month'], headlines: ['compute_actors'],
    method: 'DRAFT — Announcements of the companies\' own newsrooms per month. What a company says it builds or buys, not independently verified.' },
  { id: 'who_discloses_what', question: 'DRAFT — Which developers disclose what about their models?', charts: ['disclosure_matrix'], headlines: ['evals_published', 'external_tested'],
    method: 'DRAFT — For the releases checked, each disclosure item as a fact with its source; the matrix counts per item and developer. No score, no ranking; "not found" is as of the date of the check.' },
];
const RESEARCH_HEADLINES: HeadlineSpec[] = [
  { id: 'papers', label: 'Papers counted (Research Publications)', tracker: 'papers', kind: 'count', basis: 'DRAFT — Records of the Research Publications database (its inclusion rule: AI-policy relevance v2); the papers are listed in the database, not here.' },
  { id: 'institutions', label: 'Institutions (by ROR identifier)', tracker: 'papers', kind: 'distinct', field: 'institutions', basis: 'DRAFT — Distinct research institutions named in the papers\' affiliations, matched by ROR identifier only.' },
  { id: 'top_topic', label: 'Most frequent AI-policy topic', tracker: 'papers', kind: 'top', field: 'policy_topics', basis: 'DRAFT — The AI-policy topic with the most papers in the tracker (written keyword rules); a count, not importance.' },
  { id: 'next_conference', label: 'Next conference', tracker: 'conferences', kind: 'next', tile: false, basis: 'DRAFT — From the curated calendar, dates as the official page states them.' },
  // the figures that answer the key questions (not repeated as tiles)
  { id: 'preprints', label: 'Preprints', tracker: 'papers', kind: 'share', where: `t.publication_type = 'preprint'`, tile: false, basis: 'DRAFT — Not peer-reviewed as such.' },
  { id: 'rising_topics', label: 'Topics with more papers in the last three months than in the three before', tracker: 'papers', kind: 'rising', field: 'policy_topics', months: 3, tile: false,
    basis: 'DRAFT — For each AI-policy topic, the papers of the last three full months against the three months before (at least two papers in the later period). Two counts compared, in name order — not a growth rate, not a ranking.' },
  { id: 'institutions_on_topics', label: 'Institutions with at least one AI-policy paper', tracker: 'papers', kind: 'distinct', field: 'institutions', where: `cardinality(t.topics) > 0`, tile: false,
    basis: 'DRAFT — Distinct institutions (ROR) named in papers with at least one topic by the keyword rules.' },
  { id: 'upcoming_conferences', label: 'Conferences in the calendar from today', tracker: 'conferences', kind: 'count', where: fromTodaySql(`coalesce(t.end_date, t.event_date)`), tile: false,
    basis: 'DRAFT — Conferences of the curated list whose official page states dates from today on (by the last day, else the first). A conference dated only to the month or the year counts while that month or year has not ended.' },
];

const RESEARCH_QUESTIONS: KeyQuestion[] = [
  { id: 'growing_topics', question: 'DRAFT — Which AI-policy research topics are growing?', charts: ['topic_trends'], headlines: ['rising_topics'],
    method: 'DRAFT — Papers per month for each AI-policy topic on one shared scale; the figure compares two three-month counts. Counts of what the written queries found, not of all research.' },
  { id: 'institutions_topics', question: 'DRAFT — Which institutions publish on which topics?', charts: ['institutions_by_topic'], headlines: ['institutions_on_topics'],
    method: 'DRAFT — Institutions are identified by their ROR identifier only; a paper counts for every institution in its affiliations and every topic it has.' },
  { id: 'peer_review', question: 'DRAFT — How much of this research is peer-reviewed?', charts: ['preprints_by_month'], headlines: ['preprints'],
    method: 'DRAFT — The publication type as the source states it; a preprint is not peer-reviewed as such. It says nothing about a paper\'s quality.' },
  { id: 'when_field_meets', question: 'DRAFT — When does the field meet next?', charts: [], headlines: ['next_conference', 'upcoming_conferences'],
    method: 'DRAFT — The curated conference calendar, dates and place as each official page states them; checked again every month.' },
];

// ------------------------------------------------------------------ the six products
/** Links to databases under their names and addresses of the Phase 1 grouping (old addresses forward; docs/REDIRECTS-2026-12.md). */
export const RELATED = (xs: [string, string, string][]) => xs.map(([dataset, label, href]) => ({ dataset, ...databaseLink(dataset, { label, href }) }));
export const OBSERVATORY_PRODUCTS: Record<ObservatoryKey, ObservatoryProduct> = {
  'frontier-ai': { key: 'frontier-ai', stage: 'active', tagline: 'DRAFT — Which models are released, by whom, with what they are stated to do — and the compute behind them.',
    trackers: [MODELS, DISCLOSURES, COMPUTE, DEVELOPERS], charts: FRONTIER_CHARTS, headlines: FRONTIER_HEADLINES, leadChart: 'capability_timeline', questions: FRONTIER_QUESTIONS, planned: [], feedKinds: ['model_release', 'compute_infrastructure', 'research_milestone', 'framework_or_policy', 'evaluation'],
    related: RELATED([['evaluations', 'AI System Evaluation & Audit Database', '/evaluations/']]) },
  'ai-research': { key: 'ai-research', stage: 'active', tagline: 'DRAFT — What AI research is being published, where, by whom and on which topics — and when the field meets.',
    trackers: [PAPERS, CONFERENCES], charts: RESEARCH_CHARTS, headlines: RESEARCH_HEADLINES, leadChart: 'papers_by_topic', questions: RESEARCH_QUESTIONS, planned: [], feedKinds: ['conference', 'research_milestone'],
    related: RELATED([['research-publications', 'Research Publications', RESEARCH_PUBLICATIONS_DB.href], ['evaluations', 'AI System Evaluation & Audit Database', '/evaluations/'], ['law-and-standards', 'Global AI Law & Standards Database', '/intelligence-hub/law-and-standards/']]) },
  'ai-safety': safetyProduct(PAPERS),   // step 2 (docs/OBSERVATORIES.md §25): trackers in safety-geopolitics.ts
  'ai-risk': riskProduct(RELATED([['incident-map', 'AI Incident Map', '/registry/incident-map/'], ['enforcement', 'AI Enforcement & Litigation Tracker', '/enforcement/'], ['accountability', 'AI Accountability & Remedy Database', '/accountability/']])),   // step 2 (docs/OBSERVATORIES.md §29): trackers in risk-socioeconomic.ts
  'ai-geopolitics': geopoliticsProduct(),   // step 2 (docs/OBSERVATORIES.md §26): trackers in safety-geopolitics.ts
  'ai-socioeconomic': socioeconomicProduct(RELATED([['algorithm-register', 'Global Algorithm Register', '/intelligence-hub/algorithm-register/'], ['impact-assessments', 'AI Impact Assessment Registry', '/impact-assessments/'],
    ['governance-implementation', 'AI Governance Implementation Database', '/governance-implementation/']])),   // step 2 (docs/OBSERVATORIES.md §30): trackers in risk-socioeconomic.ts
};

export const product = (key: string): ObservatoryProduct | null => (OBSERVATORY_PRODUCTS as Record<string, ObservatoryProduct>)[key] ?? null;
export const trackerOf = (key: string, tracker: string): TrackerDef | null => product(key)?.trackers.find((t) => t.key === tracker) ?? null;
/** Every tracker of every observatory (admin review lists, preview export). */
export const ALL_TRACKERS = (): TrackerDef[] => Object.values(OBSERVATORY_PRODUCTS).flatMap((p) => p.trackers);
/** The record datasets the trackers of an observatory read (its review list). */
export const trackerDatasets = (key: string): string[] => [...new Set(product(key)?.trackers.filter((t) => !t.fromView).map((t) => t.dataset) ?? [])];
/** The Target Registry targets whose update cycles keep an observatory's PUBLIC trackers current (a view tracker names its
 *  own target; else the tracker's dataset). The registry's observatory view lists exactly these (methodology audit D2). */
export const trackerTargets = (key: string): string[] => [...new Set(product(key)?.trackers.map((t) => t.target ?? t.dataset) ?? [])];
