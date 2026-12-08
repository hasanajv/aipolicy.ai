// M8.4 — the OpenAPI 3.1 description of the public API, served at GET /v1/openapi.json (docs/API.md §2).
//
// It cannot drift from the code:
//   * test/openapi.test.ts reads the composed application's route table and fails when a /v1 or /v2 route is neither
//     described here nor listed in NOT_DESCRIBED (with its reason), when a described operation has no route, when a bulk
//     download (account/downloads.ts DOWNLOADS) is not described as needing a reader (a reader session or a
//     ticket), or the reverse;
//   * the observatories, their filters (enum vocabularies from each definition.ts), sorts and downloads are GENERATED from
//     OBSERVATORY_DEFS; the Incident Map and Register filters from the routes' own filter tables; the search parameters
//     from the route's own zod schema; the data dictionaries from DICTIONARY_DATASETS.
// Response bodies are described in detail for the API's own infrastructure (errors, datasets, dictionaries, snapshots);
// the other answers are described as JSON objects with the fields named in each summary (a full schema per endpoint is
// deferred, docs/API.md §9).
//
// WORDING: summaries and descriptions are technical documentation drafted from the code; `info.x-wording` says "approved"
// since the owner approved the public API documentation on 24 Nov 2026 (approval pack A2.1; site/src/content/api-docs.json).
import { z } from 'zod';
import { OBSERVATORY_DEFS } from '../modules/datasets/index.js';
import { publicFields, sortsOf } from '../modules/observatory/public.js';
import type { ObservatoryDef } from '../modules/observatory/types.js';
import { DOWNLOADS } from '../account/downloads.js';
import { DICTIONARY_DATASETS } from './dictionary.js';
import { ENUM_FILTERS as IM_FILTERS, SORTS as IM_SORTS } from './incidents.js';
import { ENUM_CODES as AL_CODES, SORTS as AL_SORTS } from './algorithms.js';
import { querySchema as SEARCH_QUERY } from './search.js';
import { API_KEY_HEADER } from '../modules/api/keys.js';
import { deprecationOf } from '../modules/api/deprecations.js';

export const OPENAPI_VERSION = '3.1.0';
/** The version of this description (info.version). Raised with every change of the public API; docs/API.md §3 changelog. */
export const API_DESCRIPTION_VERSION = '1.20.0';

type Method = 'get' | 'post' | 'put' | 'delete';
type Schema = Record<string, unknown>;
interface Param { name: string; in?: 'query' | 'header'; description?: string; schema?: Schema; required?: boolean }
interface Op {
  method: Method; path: string; tag: string; summary: string; description?: string;
  query?: Param[];
  /** A file or a non-JSON answer: its media type (the bulk downloads add their own security entry). */
  produces?: string;
  body?: Schema;
  /** A response schema reference (components.schemas) for 200. */
  returns?: string;
  /** Not cached publicly / changes data: documented as such. */
  notes?: string;
}

const int = (min = 1, max?: number): Schema => ({ type: 'integer', minimum: min, ...(max ? { maximum: max } : {}) });
const codes = (vals: string[], list = true): Schema => (list ? { type: 'string', description: `One code, or several separated by commas: ${vals.join(', ')}.`, pattern: `^(${vals.join('|')})(,(${vals.join('|')}))*$` } : { type: 'string', enum: vals });
const q = (name: string, description: string, schema: Schema = { type: 'string' }): Param => ({ name, description, schema });
const PAGE = q('page', 'Page number, from 1.', int(1));
const PAGE_SIZE = (max: number) => q('pageSize', `Items per page (at most ${max}).`, int(1, max));
const COUNTRY_LIST = q('country', 'ISO 3166-1 alpha-2 code, or several separated by commas.', { type: 'string', pattern: '^[A-Za-z]{2,3}(,[A-Za-z]{2,3})*$' });
const TEXT = q('q', 'Text search (at least 2 characters; accents and capitals are ignored).', { type: 'string', minLength: 2, maxLength: 120 });
const YEARS = [q('year_from', 'Only records of this year or later.', { type: 'string', pattern: '^\\d{4}$' }), q('year_to', 'Only records of this year or earlier.', { type: 'string', pattern: '^\\d{4}$' })];
const R_PACKAGE = 'A ZIP for R: the data as CSV (UTF-8), load.R (base R, no package: column types, factor and variable labels from the data dictionary), codebook.csv, README.txt (version, date, filters, licences, citation) and SHA256SUMS.txt.';
const FACETS = q('facets', '`0` leaves the facet counts out (faster).', { type: 'string', enum: ['0', '1'] });

// ------------------------------------------------------------------ generated: observatories on the shared scaffold
function observatoryOps(d: ObservatoryDef): Op[] {
  const tag = d.label;
  const filters = publicFields(d).filter((f) => f.filter && f.kind === 'enum').map((f) => q(f.name, `${f.label}.`, codes(Object.keys(f.vocab!))));
  const sorts = Object.keys(sortsOf(d));
  const listQ = [TEXT, COUNTRY_LIST, ...filters, ...YEARS, q('sort', 'Sort key; a leading "-" sorts in descending order (default -date).', { type: 'string', enum: sorts.flatMap((s) => [s, `-${s}`]) }), PAGE, PAGE_SIZE(100)];
  const exportQ = listQ.filter((p) => !['sort', 'page', 'pageSize'].includes(p.name));
  const b = d.apiPath;
  return [
    { method: 'get', path: `${b}/meta`, tag, summary: 'Fields, vocabularies with definitions, source types, sorts, live counts, date of the data, wording status.' },
    { method: 'get', path: `${b}/records`, tag, summary: 'Published records: filters, facets and pagination.', query: listQ, description: 'An unknown filter value is answered with 400 `{error: "invalid", field}`, never with an empty list.' },
    { method: 'get', path: `${b}/records/{id}`, tag, summary: `One published record by its permanent identifier (${d.prefix}-…), with sources, events, confirmed links and licence of each source.` },
    { method: 'get', path: `${b}/stats`, tag, summary: 'Counts of published records for charts (filters as /records): per facet value, year and country; amounts per year and currency, never converted.', query: exportQ },
    { method: 'get', path: `${b}/methodology`, tag, summary: 'Rules, limitations, update policy, licence, citation and codebook.' },
    { method: 'get', path: `${b}/changes`, tag, summary: 'The public list of changes of published records (50 per page).', query: [PAGE] },
    { method: 'get', path: `${b}/export.csv`, tag, summary: 'The published records as CSV (filters as /records); two licence columns per record.', query: exportQ, produces: 'text/csv' },
    { method: 'get', path: `${b}/export.json`, tag, summary: 'The published records as JSON, with licence and citation.', query: exportQ, produces: 'application/json' },
    { method: 'get', path: `${b}/export.xlsx`, tag, summary: 'The published records as Excel, with a Read me and a Codebook sheet.', query: exportQ, produces: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    { method: 'get', path: `${b}/export.r.zip`, tag, summary: 'The published records for R (filters as /records); two licence columns per record.', description: R_PACKAGE, query: exportQ, produces: 'application/zip' },
  ];
}

// ------------------------------------------------------------------ generated: Incident Map and Register filters
const imFilters = Object.entries(IM_FILTERS).map(([name, f]) => q(name, `Filter (${f.col.replace(/^c\./, '')}).`, codes(Object.keys(f.labels))));
const imList = [TEXT, COUNTRY_LIST, ...imFilters, q('grade', 'Evidence grade A, B or C (several separated by commas).', { type: 'string', pattern: '^[ABCabc](,[ABCabc])*$' }), ...YEARS];
const alFilters = Object.entries(AL_CODES).map(([name, m]) => q(name, `Filter (${name}).`, codes(Object.keys(m))));
const alList = [TEXT, COUNTRY_LIST, ...alFilters, q('source', 'Source register id(s), separated by commas.', { type: 'string' }), q('body', 'Exact public body (accents and capitals ignored).'),
  q('language', 'Language code(s) of the entry.', { type: 'string', pattern: '^[A-Za-z]{2}(,[A-Za-z]{2})*$' }), ...YEARS,
  q('withdrawn', 'Entries no longer listed by their source: excluded (default), included, or only those.', { type: 'string', enum: ['exclude', 'include', 'only'] })];
const DIR = q('dir', 'Sort direction.', { type: 'string', enum: ['asc', 'desc'] });

// ------------------------------------------------------------------ generated: search parameters from the route's schema
function searchParams(): Param[] {
  const js = z.toJSONSchema(SEARCH_QUERY, { io: 'input', unrepresentable: 'any' }) as { properties?: Record<string, Schema>; required?: string[] };
  return Object.entries(js.properties ?? {}).map(([name, schema]) => ({ name, schema, required: (js.required ?? []).includes(name) }));
}

const intelRecordQ = [TEXT, COUNTRY_LIST, q('group', 'Country group code.'), q('region', 'Region name.'), q('kind', 'Record class(es), separated by commas.'), q('subtype', 'Record type code(s).'),
  q('status', 'Status code(s).'), q('sector', 'Sector code.'), q('theme', 'Theme code.'), q('lang', 'Original language (ISO 639-1/2).'), q('grade', 'Best evidence grade at least (A–E).', { type: 'string', pattern: '^[A-E]$' }),
  q('ai', 'Relation to AI.', { type: 'string', enum: ['ai_specific', 'ai_provisions', 'indirect'] }), q('verification', 'Verification kind.', { type: 'string', enum: ['human', 'automatic'] }),
  q('outcome', 'Verification outcome(s), or the groups "verified", "unresolved", "not_verified".'), q('implementation', 'Implementation state.'), q('institution', 'Responsible institution (UUID).', { type: 'string', format: 'uuid' }),
  q('year_published', 'Year of official publication.', { type: 'string', pattern: '^\\d{4}$' }), q('year_adopted', 'Year of adoption.', { type: 'string', pattern: '^\\d{4}$' }), q('year_in_force', 'Year of entry into force.', { type: 'string', pattern: '^\\d{4}$' }),
  q('in_force_on_or_before', 'In force on or before this day (recorded in-force date and status).', { type: 'string', format: 'date' }), q('since', 'Recorded date on or after.', { type: 'string', format: 'date' }), q('until', 'Recorded date on or before.', { type: 'string', format: 'date' }),
  q('year_from', 'Year of the main recorded date (adopted, else published, introduced, announced) from (YYYY).', { type: 'string' }), q('year_to', 'Year of the main recorded date up to (YYYY).', { type: 'string' })];

// ------------------------------------------------------------------ the operations
export function operations(): Op[] {
  const T = { meta: 'API and datasets', cov: 'Coverage and sources', search: 'Search', intel: 'Intelligence (profiles, comparisons, trends)', im: 'AI Incident Map', law: 'Law & Standards',
    al: 'Algorithm Register', gov: 'AI Governance Implementation Database', reg: 'Bias Registry (aggregates only)', lib: 'Research Library', news: 'aipolicy News',
    weekly: 'aipolicy Monthly', corr: 'Corrections and organisation responses', acc: 'Reader account', ops: 'Operations',
    ke: 'Knowledge Engine (common records and graph)', obsv: 'Observatories (Pillar 2: six intelligence observatories)',
    an: 'Analysis engine (Pillar 4: signals, indicators, benchmark dimensions, gap tables)', com: 'Plans and API access (Pillar 7; draft wording)',
    lpm: 'AI Law Provision Matrix (laws coded clause by clause; draft wording)' };
  return [
    // the API itself, datasets, dictionaries, snapshots
    { method: 'get', path: '/v1/openapi.json', tag: T.meta, summary: 'This description (OpenAPI 3.1).' },
    { method: 'get', path: '/v1/datasets', tag: T.meta, summary: 'Every publicly listed dataset with live counts, update policy, version, licence, citation, limitations and links.', returns: 'DatasetList' },
    // Phase 4 (7 Dec 2026): monthly series ("Over time") and status histories
    { method: 'get', path: '/v1/series/{key}', tag: T.meta, summary: 'The monthly series of a database or observatory with at least 3 monthly points, each with its kind: (a) "When it happened" (by the date the source states) or (b) "What our record shows each month" (frozen at each snapshot), plus correction notes. Published records only; 404 while a database is hidden. {key}.csv returns the same as CSV.' },
    { method: 'get', path: '/v1/commitments-tracker/records/{id}/status-history', tag: T.meta, summary: 'Commitments Tracker (Phase 2 B): the dated public status history of one published promise; 404 while the tracker is hidden.' },
    { method: 'get', path: '/v1/commitments-tracker/due-soon', tag: T.meta, summary: 'Commitments Tracker (Phase 10 A): "Due soon" (check-by date in the next 60 days, or past it and not yet assessed) and "Recently checked" (assessed in the last 90 days); published promises and public status only; 404 while the tracker is hidden.' },
    // Phase 10 B-E (docs/DEBATES.md): published items only, labelled "Not yet reviewed by a person" until the owner reviews them
    { method: 'get', path: '/v1/debates/bills', tag: T.law, summary: 'Bills step by step: each bill with the stage reached, every step on the official record (date, words, official link) and side states (attached to another bill; dropped or expired).' },
    { method: 'get', path: '/v1/debates/bills/{slug}', tag: T.law, summary: 'One bill step by step, with its dated history of stage changes (the monthly update re-checks unfinished bills).' },
    { method: 'get', path: '/v1/debates/compare', tag: T.law, summary: 'Compare proposals: laws, bills, government recommendations and proposals about frontier or general-purpose AI on fixed questions; each answer Yes / Partly / No / Not addressed with its quote and link, or "not_researched" (never a finding). Rows by date; no score or rank.' },
    { method: 'get', path: '/v1/debates/compare.csv', tag: T.law, summary: 'Compare proposals as CSV.', produces: 'text/csv' },
    { method: 'get', path: '/v1/debates/key-texts', tag: T.law, summary: 'Key texts explained: what each text proposes, what is new, what has actually been done, and the original. Summary by aipolicy; the original text is the authority.' },
    { method: 'get', path: '/v1/debates/pages', tag: T.law, summary: 'Where the debates stand: one page per debate (question, what happened, positions on record, what is next). Empty until at least 4 complete pages passed the balance check; the status says how many are ready.' },
    { method: 'get', path: '/v1/series/status-history/{dataset}/{id}', tag: T.meta, summary: 'The dated status history of a Commitments promise or a Rules in Practice item (public statuses of published items only).' },
    // Phase 8: "In numbers" blocks and risk profiles, counted from published records only (routes/numbers.ts)
    { method: 'get', path: '/v1/numbers/{key}', tag: T.meta, summary: 'The "In numbers" block of one database or observatory page: figures, charts, their base, the data date, how far back research is complete, and what is not counted and why. Counted from published records only.' },
    { method: 'get', path: '/v1/numbers/{key}/{chart}', tag: T.meta, summary: 'One chart of an "In numbers" block as CSV ({chart} ends in .csv).', produces: 'text/csv' },
    { method: 'get', path: '/v1/risk-profiles', tag: T.meta, summary: 'The risk profiles that passed their link check (each kind of AI risk through the accountability chain). Empty until one qualifies.' },
    { method: 'get', path: '/v1/risk-profiles/{risk}', tag: T.meta, summary: 'One risk profile: the seven chain steps with their records and where the chain stops; 404 while it does not qualify.' },
    { method: 'get', path: '/v1/accountability-index', tag: T.meta, summary: 'The aipolicy AI Accountability Index (pilot): the latest published edition — every jurisdiction with its score or "not yet scored" (and what is missing), the six pillars, the paper-vs-practice gap, the rank range, robustness and what changed. Computed only from published records. 404 until the first edition is published.' },
    { method: 'get', path: '/v1/accountability-index/unit/{code}', tag: T.meta, summary: 'One jurisdiction of the index: pillars, every indicator with the records behind it (linked), and its time series of published editions.' },
    { method: 'get', path: '/v1/accountability-index/method', tag: T.meta, summary: 'The method of the index: pillars, indicators with their coding rules, sources and "not recorded" handling, weightings and aggregations.' },
    { method: 'get', path: '/v1/accountability-index/editions', tag: T.meta, summary: 'The version history of the index (published editions).' },
    { method: 'get', path: '/v1/accountability-index/corrections', tag: T.meta, summary: 'Accepted challenges and other corrections of the index, dated.' },
    { method: 'get', path: '/v1/accountability-index/download.csv', tag: T.meta, summary: 'All indicators and scores of the latest published edition (CSV).' },
    { method: 'get', path: '/v1/accountability-index/download.xlsx', tag: T.meta, summary: 'All indicators, scores and evidence of the latest published edition (Excel).' },
    { method: 'get', path: '/v1/datasets/{id}', tag: T.meta, summary: 'One listed dataset (404 for planned or internal ones).', returns: 'Dataset' },
    { method: 'get', path: '/v1/datasets/{id}/fields', tag: T.meta, summary: 'Which fields of a listed dataset the public sees (the completeness rule: shown when filled for at least the threshold share of the published records; identity fields always; subset fields within their subset): per table, each field with its class, fill rate and shown flag. Values are never returned.' },
    { method: 'get', path: '/v1/datasets/{id}/snapshots', tag: T.meta, summary: 'Versioned snapshot metadata of a dataset: version, date, record counts, data date, dictionary version, SHA-256 checksum.', returns: 'SnapshotList' },
    { method: 'get', path: '/v1/datasets/{id}/snapshots/{version}', tag: T.meta, summary: 'The snapshot manifest, byte for byte as hashed (its SHA-256 is the snapshot checksum).', returns: 'SnapshotManifest' },
    ...DICTIONARY_DATASETS.map((d): Op => ({ method: 'get', path: `${d.api}/dictionary.json`, tag: T.meta, summary: `Data dictionary of the dataset \`${d.dataset}\`: tables, fields, types, definitions and values, from the dataset's own definitions.`, returns: 'Dictionary' })),
    // SEO feed for the website build (docs/SEO-ARCHITECTURE.md §2.2, §2.4)
    { method: 'get', path: '/v1/seo/manifest', tag: T.meta, summary: 'Indexing eligibility per dataset: eligible and built-noindex items (id, key, lastmod, reason codes), merged → surviving pairs, public-key redirects, news section and region counts, version hash. Published records only; never a Bias Registry report.' },
    { method: 'get', path: '/v1/seo/records/{dataset}', tag: T.meta, summary: 'The public payloads of a dataset\'s eligible and built-noindex items, each exactly as its public detail endpoint answers (never more). 404 for the Bias Registry and Register systems.',
      query: [PAGE, PAGE_SIZE(50), q('decision', 'Only eligible or only built-noindex items.', { type: 'string', enum: ['eligible', 'noindex'] })] },
    // coverage, sources, search
    { method: 'get', path: '/v1/coverage', tag: T.cov, summary: 'Public coverage view: published counts and primary-source coverage per jurisdiction and dataset.' },
    { method: 'get', path: '/v1/sources', tag: T.cov, summary: 'The central source registry, public fields only (sources of listed datasets).', query: [TEXT, q('dataset', 'Dataset id.'), COUNTRY_LIST, q('category', 'Source category.'), q('access', 'Access kind.'), PAGE] },
    { method: 'get', path: '/v1/sources/{id}', tag: T.cov, summary: 'One source: publisher, licence and terms, datasets it feeds.' },
    { method: 'get', path: '/v1/search', tag: T.search, summary: 'Search across everything published (the databases, news, newsletter editions, research outputs, knowledge-graph entities): exact, partial, near spelling; grouped by type (layout=groups) or one ranked, paginated list (layout=list); filters by arm, database, type, country, region, evidence class and date; facets with counts; highlighted titles and passages; related records from the knowledge graph. No AI.', query: searchParams() },
    { method: 'get', path: '/v1/search/sources', tag: T.search, summary: 'The registered search sources: document type, dataset, arm and number of documents; the evidence class codes. Never the Bias Registry.' },
    { method: 'get', path: '/v1/search/suggest', tag: T.search, summary: 'Suggestions while typing.', query: [q('q', 'The text typed so far.', { type: 'string', maxLength: 120 })] },
    // intelligence layer
    { method: 'get', path: '/v1/intelligence/meta', tag: T.intel, summary: 'Method notes; per database whether and how it is counted (provenance rules).' },
    { method: 'get', path: '/v1/intelligence/countries', tag: T.intel, summary: 'The jurisdictions in scope by name, with the databases that hold published records for each.' },
    { method: 'get', path: '/v1/intelligence/countries/{code}', tag: T.intel, summary: 'Profile of a jurisdiction: per database published records, latest update, primary-source coverage, governance observations, missing coverage.' },
    { method: 'get', path: '/v1/intelligence/compare', tag: T.intel, summary: 'Two to six jurisdictions or sectors side by side (columns by name; never a score or a total).',
      query: [q('jurisdictions', 'Two to six codes, separated by commas.'), q('sectors', 'Two to six sector codes, separated by commas.'), q('jurisdiction', 'With sectors: limit to one jurisdiction.')] },
    { method: 'get', path: '/v1/intelligence/sectors', tag: T.intel, summary: 'Sectors by name, published records per database, the table of correspondences.' },
    { method: 'get', path: '/v1/intelligence/sectors/{code}', tag: T.intel, summary: 'One sector: published records and latest records per database; jurisdictions with records.', query: [q('jurisdiction', 'Limit to one jurisdiction.')] },
    { method: 'get', path: '/v1/intelligence/trends', tag: T.intel, summary: 'Published records per year and database (a change in coverage is not a change in prevalence).', query: [q('dataset', 'Dataset id.'), q('jurisdiction', 'Jurisdiction code.'), q('sector', 'Sector code.')] },
    { method: 'get', path: '/v1/intelligence/organisations', tag: T.intel, summary: 'Organisations named by published records, by name.', query: [TEXT, q('type', 'Kind of organisation.'), COUNTRY_LIST, q('role', 'Role in the records.'), q('dataset', 'Dataset id.'), PAGE, PAGE_SIZE(100)] },
    { method: 'get', path: '/v1/intelligence/organisations/{id}', tag: T.intel, summary: 'One organisation: names used, records per database with roles, confirmed links (404 `merged` with `moved_to`).' },
    { method: 'get', path: '/v1/intelligence/related/{type}/{id}', tag: T.intel, summary: 'Confirmed cross-database links of one public record (both directions).', description: '`type` is one of im_cases, intel_records, algo_systems, obs_records.' },
    // aipolicy 2.0 Knowledge Engine (draft wording): the common record layer and the knowledge graph, published data only
    { method: 'get', path: '/v1/records/meta', tag: T.ke, summary: 'The six evidence classes (definitions and the rule of each), where each common field comes from in every database, and published records per database and evidence class (counts only).' },
    { method: 'get', path: '/v1/records/{dataset}/{id}/meta', tag: T.ke, summary: 'One published record in the common shape: title, description, country and jurisdiction, responsible institution, organisation, dates, source address, type and authority, verification, evidence class with its basis, provenance, history (stored versions) and its graph node.',
      description: '`dataset` is a dataset id (law-and-standards, incident-map, algorithm-register, an observatory, governance-implementation); never the Bias Registry. `id` is the record\'s identifier.' },
    { method: 'get', path: '/v1/graph/meta', tag: T.ke, summary: 'Node categories and relation types with counts of public nodes and edges; the fixed rules that state an edge (no AI).' },
    { method: 'get', path: '/v1/graph/entities', tag: T.ke, summary: 'Public entity nodes (countries, governments, regulators, organisations, companies, laws, risks, technologies …) by name.',
      query: [q('category', 'Node category (see /v1/graph/meta).'), q('q', 'Text in the name (at least 2 characters).', { type: 'string', minLength: 2, maxLength: 120 }), q('country', 'ISO 3166-1 alpha-2 code.'), PAGE, PAGE_SIZE(100)] },
    { method: 'get', path: '/v1/graph/entities/{id}', tag: T.ke, summary: 'An entity and its public neighbours; every edge with its provenance (the record and field that state it, or the person\'s confirmation). 404 `merged` with `moved_to`.',
      query: [q('relation', 'Only this relation type.'), PAGE, PAGE_SIZE(500)] },
    { method: 'get', path: '/v1/graph/records/{type}/{id}', tag: T.ke, summary: 'A published record and its public neighbours, every edge with its provenance.',
      description: '`type` is one of intel_records, intel_institutions, im_cases, algo_systems, obs_records, gov_observations.', query: [q('relation', 'Only this relation type.'), PAGE, PAGE_SIZE(500)] },
    // aipolicy 2.0 Pillar 2 (draft wording): the six observatories as monitoring products with their own trackers (owner decision
    // of 1 Dec 2026; docs/OBSERVATORIES.md §9). Published tracker items only; never database records.
    { method: 'get', path: '/v1/observatories', tag: T.obsv, summary: 'The six observatories (frontier-ai, ai-safety, ai-risk, ai-geopolitics, ai-socioeconomic, ai-research): stage (active or in build), what each tracks, published items per tracker and the latest activity. Draft wording.' },
    { method: 'get', path: '/v1/observatories/{key}', tag: T.obsv, summary: 'One observatory: texts, what it follows, its trackers (columns, fields with codebooks, filters, sorts, notes), its charts with their rules, the monthly briefing status (AI off) and collection status.',
      description: '`key` is frontier-ai, ai-safety, ai-risk, ai-geopolitics, ai-socioeconomic or ai-research. 404 while an observatory is withdrawn.' },
    { method: 'get', path: '/v1/observatories/{key}/summary', tag: T.obsv, summary: 'Findings at a glance: headline figures of the trackers, each with the written rule it follows, and the lead chart\'s id.' },
    { method: 'get', path: '/v1/observatories/{key}/feed', tag: T.obsv, summary: 'What\'s new: the observatory\'s published developments and tracker items of a month (default: this month), each with its source, the source\'s own words and its evidence status; the most recent items; items per month.',
      query: [q('month', 'YYYY-MM.', { type: 'string', pattern: '^\\d{4}-\\d{2}$' })] },
    { method: 'get', path: '/v1/observatories/{key}/trackers/{tracker}', tag: T.obsv, summary: 'A tracker\'s published items with facets (each counted without its own filter); profiles trackers answer one profile per entity with its items; never ranked.',
      description: 'The filters are the tracker\'s own (see `filters` in GET /v1/observatories/{key}); an unknown filter or value answers 400.', query: [q('q', 'Text (2–120 characters).'), q('sort', 'A sort key of the tracker (date, name, title …).'), PAGE, PAGE_SIZE(100)] },
    { method: 'get', path: '/v1/observatories/{key}/trackers/{tracker}/data', tag: T.obsv, summary: 'Open data of a table tracker (CC BY, no account): its published items as JSON, CSV (header row first) or a Frictionless data package; licence, method and citation in the answer (Link header for CSV).',
      query: [q('format', 'json (default), csv or datapackage.', { type: 'string', enum: ['json', 'csv', 'datapackage'] }), q('q', 'Search, as on the tracker list (2 to 120 characters). The tracker\'s own filters (as on the list) are accepted too: the file then holds the matching items only; an unknown filter or value is refused (400).')] },
    { method: 'get', path: '/v1/observatories/{key}/trackers/{tracker}/compare', tag: T.obsv, summary: 'Up to four items side by side, as each source states them (model tracker).', query: [q('ids', 'Item ids, comma-separated (at most 4).')] },
    { method: 'get', path: '/v1/observatories/{key}/indicators', tag: T.obsv, summary: 'The charts\' series (monthly columns, stacked series, small multiples, dot timelines, bars), computed by written rules from published items; each with its rule.' },
    { method: 'get', path: '/v1/observatories/{key}/briefing', tag: T.obsv, summary: 'The monthly briefing\'s status: `not_generated` while AI is switched off (no text).' },
    { method: 'get', path: '/v1/observatories/{key}/method', tag: T.obsv, summary: 'Sources (collected monthly, read by a person, or not collected and why), rules, tracker scopes, chart rules, evidence classes, licence and citation.' },
    { method: 'get', path: '/v1/observatories/{key}/related', tag: T.obsv, summary: 'Related databases: links and their published-record counts only (the observatory never lists database records).' },
    // aipolicy 2.0 Pillar 4 (draft wording): the Analysis engine — deterministic, published records only, no AI (docs/ANALYSIS-METHODOLOGY.md)
    { method: 'get', path: '/v1/analysis/meta', tag: T.an, summary: 'The public features of Research & Analysis (each on or off by the owner), the outputs of the switched-on features with their query version, input hash, computation time and coverage, and the status of each methodology part (draft until the owner approves it).' },
    { method: 'get', path: '/v1/analysis/jurisdictions', tag: T.an, summary: 'Compare jurisdictions: the jurisdictions in scope (name, region, groups, whether any record is published) and the groups of countries, for choosing what to compare.' },
    { method: 'get', path: '/v1/analysis/comparison', tag: T.an, summary: 'Compare jurisdictions: one to four jurisdictions side by side, rows grouped by topic (laws and policies, institutions, enforcement and incidents, public-sector algorithms, assessments, governance indicators, observatory facts). Each cell: the count (equal to the database\'s own list for the same filter), the link to that list and the records behind it with their sources. As requested; never ranked.',
      query: [q('j', 'One to four jurisdiction codes, separated by commas (ISO 3166-1 alpha-2, or EU).')] },
    { method: 'get', path: '/v1/analysis/comparison.csv', tag: T.an, summary: 'The same comparison as a CSV file (counts, records shown, database list addresses).', query: [q('j', 'One to four jurisdiction codes, separated by commas.')] },
    { method: 'get', path: '/v1/analysis/timelines', tag: T.an, summary: 'Timeline: dated events of every database and of the observatories (laws introduced, adopted, in force; institutions established; enforcement; incidents; assessments; evaluations; standards; observatory developments), newest first, each with its record and source; a year histogram; undated records counted by kind.',
      query: [q('j', 'Up to four jurisdiction codes, separated by commas.'), q('via_eu', '`1`: for an EU member state, also the EU\'s own events (marked via_eu).'), q('group', 'A group of countries (e.g. g7, oecd, eu).'), q('types', 'Event kinds, separated by commas.'), q('from', 'First year.'), q('to', 'Last year.'), q('q', 'Words in the title.'), PAGE, PAGE_SIZE(200)] },
    { method: 'get', path: '/v1/analysis/trends', tag: T.an, summary: 'Trends: published records per year for each series, by the year the database itself uses (so a bar equals its list for that year), for all jurisdictions, up to four or a group. A change in coverage is not a change in prevalence; the current year is partial.',
      query: [q('j', 'Up to four jurisdiction codes, separated by commas.'), q('group', 'A group of countries.'), q('series', 'Series ids, separated by commas.')] },
    { method: 'get', path: '/v1/analysis/signals', tag: T.an, summary: 'Signals: significant developments flagged by written rules (binding AI instrument adopted or in force, major enforcement decision above a per-currency threshold, incident with a court or regulator outcome, new AI model, new evaluation, policy or strategy development of the observatories), each with the record that triggered it, the rule and its version, the event date, the record page and the source address; the months that have signals.',
      query: [q('rule', 'Signal rule id (SIG-…).'), q('area', 'Area of the rule.'), q('jurisdiction', 'ISO 3166-1 alpha-2 code or EU.'), q('month', 'Event month (YYYY-MM).'), q('since', 'Event date on or after (YYYY, YYYY-MM or YYYY-MM-DD).'), q('until', 'Event date on or before.'), q('recent', '`1`: only signals of the last complete months (setting).'), PAGE, PAGE_SIZE(200)] },
    { method: 'get', path: '/v1/analysis/methodology', tag: T.an, summary: 'The methodology and indicator definitions, generated from the rules the engine applies (Markdown), with each part\'s version, content hash and approval status.' },
    // AI Law Provision Matrix (draft wording): approved cells only, of laws whose Law & Standards record is public (docs/LAW-PROVISION-MATRIX.md)
    { method: 'get', path: '/v1/law-provisions/meta', tag: T.lpm, summary: 'What is published: the coded laws (each linked to its Law & Standards record), counts per coding value, the coding dates, the codebook version and the notice "Information, not legal advice".' },
    { method: 'get', path: '/v1/law-provisions/codebook', tag: T.lpm, summary: 'The codebook: themes, the coding values with their definitions ("not found" means not found in the text on the coding date), and each provision with its question, definition and structured fields.' },
    { method: 'get', path: '/v1/law-provisions/matrix', tag: T.lpm, summary: 'Laws × provisions: every published cell with its value, article, exact quotation from the official text (and a working translation where the text is not in English), structured values (thresholds, amounts in the currency of the text, dates), coder note, address and coding date.',
      query: [q('laws', 'Matrix law keys, separated by commas (default: every coded law).'), q('provisions', 'Provision keys, separated by commas (default: all).'), q('theme', 'One theme of the codebook.', { type: 'string', enum: ['scope', 'risk', 'obligations', 'gpai', 'rights', 'governance'] }),
        q('as_of', 'Changes over time: the answers as aipolicy published them on that day (YYYY-MM-DD; 404 while the history is not public).', { type: 'string', format: 'date' })],
      description: 'A cell that is not published is simply absent from the answer. `under_recheck: true` marks a cell whose law record changed since it was coded and is being read again. While the history is public, each cell also has `text_version`, `history_count` and `last_change_kind`. An unknown provision or theme is answered with 400.' },
    { method: 'get', path: '/v1/law-provisions/matrix.csv', tag: T.lpm, summary: 'The same cells as a CSV file, one row per cell (the notice on the first line).', produces: 'text/csv',
      query: [q('laws', 'Matrix law keys, separated by commas.'), q('provisions', 'Provision keys, separated by commas.'), q('theme', 'One theme of the codebook.'), q('as_of', 'The answers as published on that day (YYYY-MM-DD; 404 while the history is not public).', { type: 'string', format: 'date' })] },
    { method: 'get', path: '/v1/law-provisions/laws/{id}/provisions', tag: T.lpm, summary: 'One coded law with its published cells. `id` is the matrix key, the id of the Law & Standards record, or that record\'s public key.' },
    { method: 'get', path: '/v1/law-provisions/provisions/{key}', tag: T.lpm, summary: 'One provision across every coded law: the codebook entry and each law\'s published cell (null where none is published).' },
    // Changes over time (S2; draft wording): every published version of an answer, tied to a text version of its law; 404 while lpm_settings.public_api_history is off.
    // Approval basis and date only, never a name (owner decision D5). Every answer carries the note "aipolicy shows what each text says. It does not rate a change."
    { method: 'get', path: '/v1/law-provisions/laws/{id}/text-versions', tag: T.lpm, summary: 'Changes over time: the law\'s text versions in order (the current one and every one with published answers): stage, text form, standing with the official words that show it, official reference, dates of the text and of its application (each with its precision), coding date, whether current; and the published links to other laws with their basis.' },
    { method: 'get', path: '/v1/law-provisions/laws/{id}/provisions/{key}/history', tag: T.lpm, summary: 'Changes over time: every published version of one answer across the law\'s text versions, oldest first: value, article, quotation (and working translation), text version, source, coding date, approval basis and date, the kind of change (first_coding, text_change, correction, codebook_change), the reason of a correction or redefinition, and when it was superseded.' },
    { method: 'get', path: '/v1/law-provisions/laws/{id}/changes', tag: T.lpm, summary: 'What changed in the text: two text versions of the law compared question by question (default: the one before the current text, and the current text). Each question has its class (answer_differs, recorded_values_differ, same_answer_other_words, unchanged, not_comparable) and both answers side by side; counts per class; corrections by aipolicy listed apart (`corrections`), never as a change of the law. The classes name what differs; there is no class for a direction.',
      query: [q('from', 'The earlier text version (id or slug).'), q('to', 'The later text version (id or slug).')] },
    { method: 'get', path: '/v1/law-provisions/changes', tag: T.lpm, summary: 'Published text changes and corrections since a date, across the laws, each with its kind (a new text of the law, or a correction of aipolicy\'s reading of the same text).', query: [{ ...q('since', 'Published on or after (YYYY-MM-DD); required (400 without it).', { type: 'string', format: 'date' }), required: true }] },
    { method: 'get', path: '/v1/law-provisions/history.csv', tag: T.lpm, summary: 'Every published version of every answer, one row each (long format: law, text version with stage, form, standing and dates, question, version number, kind of change, value, article, quotation, approval basis and dates, whether it is the current answer, the reason of a correction). The notice on the first line; cells that a spreadsheet would read as a formula are neutralised.', produces: 'text/csv',
      query: [q('laws', 'Matrix law keys, separated by commas (default: every law).')] },
    { method: 'get', path: '/v1/law-provisions/history.json', tag: T.lpm, summary: 'The same rows as history.csv, as JSON (`columns` and `rows`).', query: [q('laws', 'Matrix law keys, separated by commas (default: every law).')] },
    { method: 'get', path: '/v1/law-provisions/text-versions.csv', tag: T.lpm, summary: 'Every shown text version of every law, one row each, as a CSV file.', produces: 'text/csv' },
    { method: 'get', path: '/v1/law-provisions/law-links.csv', tag: T.lpm, summary: 'The published links between laws of the matrix (repealed and re-enacted, replaced, same subject) with their basis and quotation, as a CSV file.', produces: 'text/csv' },
    // Duties on the state (S3, part of the AI Law Provision Matrix; draft wording): published duties and delivery records only, 404 while switched off
    { method: 'get', path: '/v1/state-duties/meta', tag: T.lpm, summary: 'Duties on the state: the laws covered, duties per type and per deadline kind, units per delivery status (units, not duties; "not yet checked by aipolicy" counted apart), the deadline groups of today, the "as of" range, the codebook version and the ten limits of the method.' },
    { method: 'get', path: '/v1/state-duties/codebook', tag: T.lpm, summary: 'The codebook of duties on the state: the inclusion rule, the duty types, the deadline kinds and anchors, the delivery statuses with what each needs, the kinds of official source and the evidence rule.' },
    { method: 'get', path: '/v1/state-duties/laws/{id}', tag: T.lpm, summary: 'One law\'s published duties: type, addressee as written, article, exact quotation (with a working translation where the text is not in English), the deadline (as written, or the rule and the date computed by aipolicy), and per unit the delivery status with the official source and its words, or the places searched and the date. `id` is the matrix key.' },
    { method: 'get', path: '/v1/state-duties/duties/{id}', tag: T.lpm, summary: 'One published duty (SD-<law>-<nnn>) with its units and their delivery status.' },
    { method: 'get', path: '/v1/state-duties/duties/{id}/history', tag: T.lpm, summary: 'The time series of one duty: every published version of the duty (first coding, text change, correction, codebook change) and every published version of each delivery record (status, evidence, "as of"), with the public corrections. Approval basis and date only; no names.' },
    { method: 'get', path: '/v1/state-duties/deadlines', tag: T.lpm, summary: 'Deadlines for governments: one row per duty × unit × period with a stated or computed due date (kind "duty_on_government" of the Deadlines Calendar), its delivery status, "as of" date and the groups of today (due in the next 90 days, deadline passed, done, not yet checked).',
      query: [q('from', 'Due on or after (YYYY, YYYY-MM or YYYY-MM-DD; compared at the precision of both dates).'), q('to', 'Due on or before.'), q('status', 'Delivery status codes, separated by commas.'), q('jurisdiction', 'The law\'s or the unit\'s jurisdiction as named on the page.'), q('type', 'Duty types, separated by commas.'), q('law', 'A matrix law key.')] },
    { method: 'get', path: '/v1/state-duties/deadlines.ics', tag: T.lpm, summary: 'The same due dates as an iCal calendar (dates given to the day only), each event labelled "Duty on the government" and linked to its law\'s page.', produces: 'text/calendar',
      query: [q('from', 'Due on or after.'), q('to', 'Due on or before.'), q('status', 'Delivery status codes.'), q('jurisdiction', 'Jurisdiction.'), q('type', 'Duty types.'), q('law', 'A matrix law key.')] },
    { method: 'get', path: '/v1/state-duties/duties.csv', tag: T.lpm, summary: 'Every published duty as a CSV file (the notice on the first line; cells that a spreadsheet would read as a formula are neutralised).', produces: 'text/csv' },
    { method: 'get', path: '/v1/state-duties/delivery.csv', tag: T.lpm, summary: 'Every unit of every published duty with its published delivery status and evidence (a unit without a record is a row "not_assessed"), as a CSV file.', produces: 'text/csv' },
    { method: 'get', path: '/v1/state-duties/delivery-history.csv', tag: T.lpm, summary: 'Every published version of every delivery record (the time series), as a CSV file.', produces: 'text/csv' },
    { method: 'get', path: '/v1/state-duties/searches.csv', tag: T.lpm, summary: 'Every search of a declared official place behind a published delivery record: place, address, date, terms and result, as a CSV file.', produces: 'text/csv' },
    // Incident Map
    { method: 'get', path: '/v1/incidents/meta', tag: T.im, summary: 'Vocabularies, status groups, field labels, counts and date of the data.' },
    { method: 'get', path: '/v1/incidents/dashboard', tag: T.im, summary: 'Figures of the map page (published cases only).' },
    { method: 'get', path: '/v1/incidents/map', tag: T.im, summary: 'Published cases with coordinates or country, for the map.' },
    { method: 'get', path: '/v1/incidents/timeline', tag: T.im, summary: 'Cases by date of the key ruling, decision or report.', query: [q('n', 'Number of cases.', int(1)), q('events', '`1` adds the dated events.'), q('from', 'From (year or date).'), q('to', 'To (year or date).')] },
    { method: 'get', path: '/v1/incidents/cases', tag: T.im, summary: 'Published cases: filters, facets, sorting and pagination.', query: [...imList, q('sort', 'Sort key (default: relevance with a text search, else date).', { type: 'string', enum: ['relevance', ...Object.keys(IM_SORTS)] }), DIR, FACETS, PAGE, PAGE_SIZE(100)] },
    { method: 'get', path: '/v1/incidents/cases/{id}', tag: T.im, summary: 'One published case (IM-…) with its sources and timeline.' },
    { method: 'get', path: '/v1/incidents/changes', tag: T.im, summary: 'Changes of published cases (added, updated, corrected, withdrawn).', query: [PAGE, q('type', 'Kind of change.'), q('month', 'Month (YYYY-MM).'), q('baseline', '`1` includes the initial publication.')] },
    { method: 'get', path: '/v1/incidents/methodology', tag: T.im, summary: 'Inclusion rules, wording rules, limitations, licence, citation and codebook.' },
    { method: 'get', path: '/v1/incidents/export.csv', tag: T.im, summary: 'Published cases as CSV (filters as /cases).', query: imList, produces: 'text/csv' },
    { method: 'get', path: '/v1/incidents/export.json', tag: T.im, summary: 'Published cases as JSON with licence and citation (filters as /cases).', query: imList, produces: 'application/json' },
    { method: 'get', path: '/v1/incidents/export.r.zip', tag: T.im, summary: 'Published cases for R (filters as /cases).', description: R_PACKAGE, query: imList, produces: 'application/zip' },
    { method: 'get', path: '/v1/incidents/dataset', tag: T.im, summary: 'The Incident Map workbook (Excel: Read me, Cases, Sources, Codebook).', produces: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    // Law & Standards (Intelligence Hub)
    { method: 'get', path: '/v1/intel/meta', tag: T.law, summary: 'Vocabularies (classes, types, statuses, sectors, themes), counts, licence and citation.' },
    { method: 'get', path: '/v1/intel/methodology', tag: T.law, summary: 'Methodology, evidence grades, verification outcomes, licence and citation.' },
    { method: 'get', path: '/v1/intel/overview', tag: T.law, summary: 'Overview figures of the published records.' },
    { method: 'get', path: '/v1/intel/highlights', tag: T.law, summary: 'Recent published records and developments.' },
    { method: 'get', path: '/v1/intel/stats', tag: T.law, summary: 'Counts of published records by class, status and jurisdiction.' },
    { method: 'get', path: '/v1/intel/dashboard', tag: T.law, summary: 'Figures of the Law & Standards page.' },
    { method: 'get', path: '/v1/intel/map-metrics', tag: T.law, summary: 'Per-jurisdiction figures for the map.' },
    { method: 'get', path: '/v1/intel/countries', tag: T.law, summary: 'Jurisdictions with published records.' },
    { method: 'get', path: '/v1/intel/countries/{slug}', tag: T.law, summary: 'Profile of one jurisdiction: records, institutions, developments.' },
    { method: 'get', path: '/v1/intel/countries/{slug}/at', tag: T.law, summary: 'The jurisdiction\'s instruments as recorded on a given date.', query: [q('date', 'The day (YYYY-MM-DD).', { type: 'string', format: 'date' })] },
    { method: 'get', path: '/v1/intel/records', tag: T.law, summary: 'Published records: filters, sorting and pagination.', query: [...intelRecordQ, q('sort', 'Sort key.'), q('facets', '1: also answer counts per value of each filter (country, kind, status, ai, sector, theme, year), each counted without its own filter.'), PAGE, PAGE_SIZE(50)] },
    { method: 'get', path: '/v1/intel/records/{id}', tag: T.law, summary: 'One published record (UUID) with evidence, verification and implementation.' },
    { method: 'get', path: '/v1/intel/records/{id}/timeline', tag: T.law, summary: 'The legal timeline of a record (versions and dated events).' },
    { method: 'get', path: '/v1/intel/records/{id}/diff', tag: T.law, summary: 'Differences between two stored versions of a record\'s official text.', query: [q('document', 'Document id.'), q('from', 'Earlier version.'), q('to', 'Later version.')] },
    { method: 'get', path: '/v1/intel/institutions', tag: T.law, summary: 'Published institutions (regulators, authorities, bodies).', query: [COUNTRY_LIST, q('type', 'Institution type.'), TEXT, q('region', 'Region name.')] },
    { method: 'get', path: '/v1/intel/institutions/{id}', tag: T.law, summary: 'One published institution with the records it issued.' },
    { method: 'get', path: '/v1/intel/institutions/{id}/timeline', tag: T.law, summary: 'The timeline of an institution.' },
    { method: 'get', path: '/v1/intel/developments', tag: T.law, summary: 'Dated developments.', query: [COUNTRY_LIST, q('group', 'Country group.'), q('region', 'Region.'), q('category', 'Category.'), q('sector', 'Sector.'), q('institution', 'Institution (UUID).'), q('since', 'From (date).'), q('until', 'To (date).'), TEXT, q('verified', '`1`: verified only.'), q('limit', 'Number of items.', int(1)), PAGE] },
    { method: 'get', path: '/v1/intel/calendar', tag: T.law, summary: 'Dates ahead and behind (entry into force, applicability, deadlines).', query: [q('from', 'From (date).'), q('to', 'To (date).'), COUNTRY_LIST] },
    { method: 'get', path: '/v1/intel/implementation', tag: T.law, summary: 'Milestones, implementation updates and targets of instruments.', query: [COUNTRY_LIST] },
    { method: 'get', path: '/v1/intel/international', tag: T.law, summary: 'International and supranational instruments.' },
    { method: 'get', path: '/v1/intel/sectors', tag: T.law, summary: 'Published records per sector.' },
    { method: 'get', path: '/v1/intel/sectors/{code}', tag: T.law, summary: 'Published records of one sector.' },
    { method: 'get', path: '/v1/intel/compare', tag: T.law, summary: 'Jurisdictions or groups side by side.', query: [q('countries', 'Codes separated by commas.'), q('groups', 'Group codes separated by commas.')] },
    { method: 'get', path: '/v1/intel/changes', tag: T.law, summary: 'Recent changes of published records.' },
    { method: 'get', path: '/v1/intel/convergence', tag: T.law, summary: 'Shared instruments and frameworks across jurisdictions (counts only).' },
    { method: 'get', path: '/v1/intel/trends', tag: T.law, summary: 'Published records per year.' },
    { method: 'get', path: '/v1/intel/graph', tag: T.law, summary: 'Records, institutions and their recorded relations as a graph.', query: [COUNTRY_LIST] },
    { method: 'get', path: '/v1/intel/search', tag: T.law, summary: 'Search in published records and institutions.', query: [TEXT, q('length', 'Number of results.', int(1)), COUNTRY_LIST, q('kind', 'Record class.'), q('sector', 'Sector code.')] },
    { method: 'post', path: '/v1/intel/reports', tag: T.law, summary: 'A filtered report of published records (JSON or Word).', produces: 'application/json',
      body: { type: 'object', additionalProperties: false, properties: { title: { type: 'string', maxLength: 200 }, countries: { type: 'array', items: { type: 'string' }, maxItems: 60 }, groups: { type: 'array', items: { type: 'string' }, maxItems: 8 },
        sectors: { type: 'array', items: { type: 'string' }, maxItems: 8 }, kinds: { type: 'array', items: { type: 'string' }, maxItems: 8 }, from: { type: 'string', maxLength: 10 }, to: { type: 'string', maxLength: 10 }, format: { type: 'string', enum: ['json', 'docx'] } } } },
    { method: 'get', path: '/v1/intel/export.csv', tag: T.law, summary: 'Published records as CSV (filters as /records), with citation and methodology lines below the table.', query: intelRecordQ, produces: 'text/csv' },
    { method: 'get', path: '/v1/intel/export.json', tag: T.law, summary: 'Published records as JSON with licence and citation (filters as /records).', query: intelRecordQ, produces: 'application/json' },
    { method: 'get', path: '/v1/intel/export.r.zip', tag: T.law, summary: 'Published records and institutions/developments for R, with the public workbook\'s columns (filters as /records narrow the records; country also the institutions).', description: R_PACKAGE, query: intelRecordQ, produces: 'application/zip' },
    { method: 'get', path: '/v1/intel/institutions/export.json', tag: T.law, summary: 'Published institutions and developments as JSON with licence and citation (the public workbook\'s columns).', query: [COUNTRY_LIST], produces: 'application/json' },
    { method: 'get', path: '/v1/intel/briefings', tag: T.law, summary: 'The latest published briefing (global or one country).', query: [q('country', 'Country code.')] },
    { method: 'get', path: '/v1/intel/dataset', tag: T.law, summary: 'The latest public monthly dataset: version, date, files, citation.' },
    { method: 'get', path: '/v1/intel/dataset/download', tag: T.law, summary: 'Download the public monthly dataset (Excel workbook, or one table as CSV).', query: [q('format', 'xlsx (default) or csv.', { type: 'string', enum: ['xlsx', 'csv'] }), q('table', 'With csv: the table.'), q('period', 'A published period (YYYY-MM); default the latest.')], produces: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    // Algorithm Register
    { method: 'get', path: '/v1/algorithms/meta', tag: T.al, summary: 'Vocabularies, field labels, counts, version and date of the data.' },
    { method: 'get', path: '/v1/algorithms/dashboard', tag: T.al, summary: 'Figures of the Register page.', query: [q('kind', 'Kind of record.')] },
    { method: 'get', path: '/v1/algorithms/map', tag: T.al, summary: 'Entries per jurisdiction for the map.', query: [q('kind', 'Kind of record.')] },
    { method: 'get', path: '/v1/algorithms/systems', tag: T.al, summary: 'Register entries: filters, facets, sorting and pagination.', query: [...alList, q('sort', 'Sort key.', { type: 'string', enum: ['relevance', ...Object.keys(AL_SORTS)] }), DIR, FACETS, PAGE, PAGE_SIZE(100)] },
    { method: 'get', path: '/v1/algorithms/systems/{id}', tag: T.al, summary: 'One Register entry with its source fields and provenance.' },
    { method: 'get', path: '/v1/algorithms/countries', tag: T.al, summary: 'Jurisdictions with entries.' },
    { method: 'get', path: '/v1/algorithms/countries/{code}', tag: T.al, summary: 'Entries and sources of one jurisdiction.' },
    { method: 'get', path: '/v1/algorithms/sources', tag: T.al, summary: 'The source registers with their licences.' },
    { method: 'get', path: '/v1/algorithms/sources/{id}', tag: T.al, summary: 'One source register.' },
    { method: 'get', path: '/v1/algorithms/landscape', tag: T.al, summary: 'Entries by policy area, function and technology (counts).' },
    { method: 'get', path: '/v1/algorithms/coverage', tag: T.al, summary: 'Which jurisdictions have a source register, and what each holds.' },
    { method: 'get', path: '/v1/algorithms/changes', tag: T.al, summary: 'Changes between monthly snapshots.', query: [q('type', 'Kind of change.'), COUNTRY_LIST, q('snapshot', 'Snapshot id.'), PAGE] },
    { method: 'get', path: '/v1/algorithms/methodology', tag: T.al, summary: 'Data specification, codebook, limitations, licence and citation.' },
    { method: 'get', path: '/v1/algorithms/export.csv', tag: T.al, summary: 'Register entries as CSV (filters as /systems).', query: alList, produces: 'text/csv' },
    { method: 'get', path: '/v1/algorithms/export.json', tag: T.al, summary: 'Register entries as JSON with licence, citation and the licence of each source register (filters as /systems).', query: alList, produces: 'application/json' },
    { method: 'get', path: '/v1/algorithms/export.r.zip', tag: T.al, summary: 'Register entries for R (filters as /systems); README lists the licence of each source register.', description: R_PACKAGE, query: alList, produces: 'application/zip' },
    { method: 'get', path: '/v1/algorithms/dataset', tag: T.al, summary: 'The Register workbook (Excel).', produces: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    // observatories (generated)
    ...OBSERVATORY_DEFS.flatMap(observatoryOps),
    // Governance Implementation
    { method: 'get', path: '/v1/governance-implementation/meta', tag: T.gov, summary: 'Dimensions, layers, value statuses, counts, licence and citation (never a score).' },
    { method: 'get', path: '/v1/governance-implementation/indicators', tag: T.gov, summary: 'The codebook (draft and approved indicators, each labelled; no values).', query: [q('dimension', 'Dimension id.'), q('layer', 'Layer.'), q('status', 'draft or approved.')] },
    { method: 'get', path: '/v1/governance-implementation/indicators/{id}', tag: T.gov, summary: 'One indicator, its versions and decisions, and its public observations.' },
    { method: 'get', path: '/v1/governance-implementation/coverage', tag: T.gov, summary: 'Per approved indicator, in codebook order: public observations and jurisdictions, by value state and value. No total across indicators.' },
    { method: 'get', path: '/v1/governance-implementation/jurisdictions', tag: T.gov, summary: 'Jurisdictions with public observations, by name.' },
    { method: 'get', path: '/v1/governance-implementation/jurisdictions/{code}', tag: T.gov, summary: 'Public observations of one jurisdiction for the approved indicators (or "not collected").' },
    ...(['codebook', 'observations'] as const).flatMap((t) => ([['csv', 'text/csv', 'CSV'], ['json', 'application/json', 'JSON'], ['xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'XLSX'], ['r.zip', 'application/zip', 'a ZIP for R']] as const).map(([f, mt, name]): Op => (
      { method: 'get', path: `/v1/governance-implementation/${t}.${f}`, tag: T.gov, summary: t === 'codebook' ? `The codebook as ${name}.` : `The public observations as ${name} (two licence columns).`, ...(f === 'r.zip' ? { description: R_PACKAGE } : {}), produces: mt }))),
    // Bias Registry (aggregates only)
    { method: 'get', path: '/v1/registry/stats', tag: T.reg, summary: 'Aggregate statistics of the reports that qualify for publication (withheld below the public threshold). Never a report.' },
    { method: 'get', path: '/v1/registry/pulse', tag: T.reg, summary: 'The monthly pulse of the Registry (aggregates only).' },
    { method: 'get', path: '/v1/registry/aggregates.csv', tag: T.reg, summary: 'One published aggregate table as CSV (the figures of /stats; 404 `not_published` below the public threshold). Never a report.', query: [q('table', 'counts (default), monthly or rights.', { type: 'string', enum: ['counts', 'monthly', 'rights'] })], produces: 'text/csv' },
    { method: 'get', path: '/v1/registry/aggregates.json', tag: T.reg, summary: 'The three published aggregate tables (counts, monthly, rights) as JSON with licence and citation; 404 `not_published` below the threshold.', produces: 'application/json' },
    { method: 'get', path: '/v1/registry/aggregates.xlsx', tag: T.reg, summary: 'The three published aggregate tables as Excel (Read me and one sheet per table); 404 `not_published` below the threshold.', produces: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    { method: 'get', path: '/v1/registry/aggregates.r.zip', tag: T.reg, summary: 'The three published aggregate tables for R; 404 `not_published` below the threshold.', description: R_PACKAGE, produces: 'application/zip' },
    // Research Library and instrument
    { method: 'get', path: '/v1/research/meta', tag: T.lib, summary: 'Vocabularies of the Research Library.' },
    { method: 'get', path: '/v1/research/outputs', tag: T.lib, summary: 'Published research outputs.', query: [q('kind', 'Kind of output.'), q('topic', 'Topic.'), COUNTRY_LIST, q('year', 'Year.'), q('institution', 'Institution.'), TEXT, q('limit', 'Items per page.', int(1)), PAGE] },
    { method: 'get', path: '/v1/research/outputs/{slug}', tag: T.lib, summary: 'One research output.' },
    { method: 'get', path: '/v1/research/codebook', tag: T.lib, summary: 'The Bias Registry instrument: questions, option codes, value labels and export columns.' },
    // News and Weekly (published editions only)
    { method: 'get', path: '/v1/news/front', tag: T.news, summary: 'The News front page (published articles only).' },
    { method: 'get', path: '/v1/news', tag: T.news, summary: 'Published articles: filters and pagination.', query: [q('category', 'Category.'), q('tag', 'Tag.'), q('region', 'Region.'), COUNTRY_LIST, q('jurisdiction', 'Jurisdiction.'), q('from', 'From (date).'), q('to', 'To (date).'), TEXT, q('before', 'Cursor: published before.'), q('sort', 'date or relevance.', { type: 'string', enum: ['date', 'relevance'] }), q('limit', 'Items per page.', int(1)), PAGE] },
    { method: 'get', path: '/v1/news/article/{slug}', tag: T.news, summary: 'One published article with sources and corrections.' },
    { method: 'get', path: '/v1/news/all', tag: T.news, summary: 'Every published article (short form).' },
    { method: 'get', path: '/v1/news/meta', tag: T.news, summary: 'Categories, tags, regions and countries with published articles.' },
    { method: 'get', path: '/v1/news/briefing', tag: T.news, summary: 'The Daily Briefing of a day.', query: [q('day', 'The day (YYYY-MM-DD).', { type: 'string', format: 'date' })] },
    { method: 'get', path: '/v1/news/briefings', tag: T.news, summary: 'Recent Daily Briefings.' },
    { method: 'get', path: '/v1/features', tag: T.ops, summary: 'Which not-yet-public features have their prerequisites on this server (AI, payments, e-mail, declared operators): booleans only. A feature is shown on the site only once it is also switched on in the site build.' },
    { method: 'get', path: '/v1/news/digest', tag: T.news, summary: 'The daily top AI-policy stories, selected by written rules without AI (approved days and items only): the latest approved day, or `day`. No approved day: `{ day: null, items: [], none: true }`.', query: [q('day', 'The day (YYYY-MM-DD).', { type: 'string', format: 'date' })] },
    { method: 'get', path: '/v1/news/digests', tag: T.news, summary: 'The approved days of the daily top AI-policy stories, newest first.' },
    { method: 'get', path: '/v1/news/sitemap.xml', tag: T.news, summary: 'News sitemap (last 48 hours).', produces: 'application/xml' },
    { method: 'get', path: '/v1/news/feed.xml', tag: T.news, summary: 'RSS feed of published articles.', query: [q('category', 'Category.')], produces: 'application/rss+xml' },
    { method: 'get', path: '/v1/news/images/{sha}/{file}', tag: T.news, summary: 'An approved article image (AVIF, WebP or JPEG).', produces: 'image/*' },
    { method: 'get', path: '/v1/news/{id}', tag: T.news, summary: 'One published article by id.' },
    { method: 'get', path: '/v1/newsletter/editions', tag: T.weekly, summary: 'Published editions of aipolicy Monthly (and of aipolicy Weekly before it).' },
    { method: 'get', path: '/v1/newsletter/editions/{file}', tag: T.weekly, summary: 'One published edition (web edition).', produces: 'text/html' },
    // M7.5 corrections and organisation responses (the request form itself is a site form: NOT_DESCRIBED)
    { method: 'get', path: '/v1/corrections/meta', tag: T.corr, summary: 'What can be asked (correction, organisation response), about which datasets, the limits and the personal-data rules, and the wording status.' },
    { method: 'get', path: '/v1/corrections/records/{dataset}/{id}', tag: T.corr, summary: 'The public correction history of one public record (dated entries a person published, withdrawn ones with their note) and the organisation responses published with consent; 404 when the record is not public. For News, {id} is the article slug.' },
    { method: 'get', path: '/v1/corrections/recent', tag: T.corr, summary: 'Published corrections across the datasets, newest first (records still public only).', query: [q('since', 'From (date).', { type: 'string', format: 'date' }), q('until', 'Until (date).', { type: 'string', format: 'date' }), q('dataset', 'Dataset id.'), q('limit', 'Items (1–200).', int(1))] },
    // reader account: what a client needs for the bulk downloads
    { method: 'post', path: '/v1/account/login', tag: T.acc, summary: 'Ask for a sign-in link by e-mail (free reader account; bulk downloads do not need one).', body: { type: 'object', required: ['email'], properties: { email: { type: 'string', format: 'email' }, captchaToken: { type: 'string' } } } },
    { method: 'post', path: '/v1/account/session', tag: T.acc, summary: 'Exchange the token of the sign-in link for a session token (sent as `Authorization: Bearer …`).', body: { type: 'object', required: ['token'], properties: { token: { type: 'string' } } } },
    { method: 'post', path: '/v1/account/download-ticket', tag: T.acc, summary: 'A two-minute ticket address for one bulk download by a signed-in reader (bulk downloads are free with a reader account; the ticket lets a plain link fetch the file).', body: { type: 'object', required: ['path'], properties: { path: { type: 'string', description: 'The download path with its query.' } } }, notes: 'reader' },
    // aipolicy 2.0 Phase 6: plans and API access (docs/COMMERCE.md; draft wording). The reader's own subscription routes are NOT_DESCRIBED.
    { method: 'get', path: '/v1/commerce/products', tag: T.com, summary: 'Published plans and products with their price (US$), billing interval, what each includes and how it is bought (checkout or contact). Empty until the owner publishes prices.' },
    { method: 'get', path: '/v1/commerce/api/plan', tag: T.com, summary: 'Premium endpoint: what the API key sent may do (scopes, limits, whether its API access plan is active, the premium endpoints). Needs an `X-API-Key` with API access (401 without a key, 402 without an active plan).' },
    // operations
    { method: 'get', path: '/v1/health', tag: T.ops, summary: 'Liveness, including the database (for the Docker health check).' },
    { method: 'get', path: '/v1/ready', tag: T.ops, summary: 'Readiness: database, migrations current, worker heartbeat — each "ok" or "fail"; 200 or 503 (for an uptime monitor).' },
  ];
}

/** Routes of /v1 and /v2 that are deliberately NOT part of the open research API, with the reason (checked by the test). */
export const NOT_DESCRIBED: { route: RegExp; reason: string }[] = [
  // Phase 9 (Monday prompt, 7 Dec 2026), added with Phase 10: both are behind site switches that are off
  { route: /^GET \/v1\/office-lookup\//, reason: '"Look up a public office" (Phase 9 A): answers 404 until its go-live threshold is met; described here when it operates (docs/OFFICE-LOOKUP.md).' },
  { route: /^GET \/v1\/embeds\//, reason: 'Charts others can embed (Phase 9 B; also the "Compare proposals" table, Phase 10 C): the iframe page and its chart data, for embedding sites, not the data API; off until the owner approves the licence (docs/CHART-EMBEDS.md).' },
  // STUBS of the over-time and state-duties design (docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §2.8, §3.7). Each route is
  // described above (tag "AI Law Provision Matrix") by its package when it operates, and its row here is then removed.
  { route: /^GET \/v1\/analysis\/(early-warning|benchmark|benchmark\/ranking|effectiveness|policy-technology-gap)$/, reason: 'Analyses switched off by the owner (1 Dec 2026): not public; they answer 404 not_published until the owner publishes them (docs/ANALYSIS-METHODOLOGY.md §0).' },
  { route: /^(POST|DELETE) \/v1\/reports(\/|$)|^POST \/v2\/reports$/, reason: 'Bias Registry intake: confidential reports from the site\'s form, never data of the API.' },
  { route: /^POST \/v1\/(subscriptions|contact)(\/|$)/, reason: 'Site forms (subscriptions, contact).' },
  { route: /^POST \/v1\/corrections\/requests$/, reason: 'Site form (correction requests and organisation responses, M7.5): rate-limited, captcha-ready, personal data; the public history is described.' },
  { route: /^POST \/v1\/collect$/, reason: 'The site\'s own cookie-free page-view counter.' },
  { route: /^(GET|POST) \/v1\/experiments(\/|$)/, reason: 'Research Lab study participation (consent flows of the site and the app).' },
  { route: /^(GET|POST|PUT|DELETE) \/v1\/account\/(?!login$|session$|download-ticket$)/, reason: 'The reader\'s own account (personal data, saved items, alerts): the site\'s and the app\'s, not the data API.' },
  { route: /^(GET|POST) \/v1\/newsletter\/(preferences|mail-events)$/, reason: 'Subscriber preferences (by a personal token) and the mail provider\'s event hook.' },
  { route: /^(GET|POST) \/v1\/news\/push\//, reason: 'Browser push sign-up of the site and the app.' },
  { route: /^POST \/v1\/intel\/ask$/, reason: '"Ask aipolicy" is in build and AI is switched off.' },
  { route: /^GET \/v1\/app\/(latest|download)$/, reason: 'The downloadable aipolicy app: the website\'s /get-app/ page reads the current version and offers its file; not data of the API.' },
  { route: /^(GET|POST|DELETE) \/v1\/research-assistant(\/|$)/, reason: '"Ask aipolicy" research assistant (not shown publicly until AI and subscriptions are on): the site\'s guided research page, a reader\'s saved sessions and exports, and the AI answering mode (switched off). The data it reads is described under each database.' },
  { route: /^(GET|POST) \/v1\/commerce\/(checkout|me|portal|cancel|resume|licences\/claim|api-keys)(\/|$)/, reason: 'The reader\'s own subscription, licence seat and API keys (signed-in account pages of the site and the app; personal data), documented in docs/COMMERCE.md.' },
  { route: /^POST \/v1\/commerce\/webhooks\/stripe$/, reason: 'Stripe\'s payment webhook (signed by Stripe; not for clients).' },
  { route: /^GET \/v1\/research\/export\.csv$/, reason: 'Registry research export: only with a token issued by staff (k-anonymous, per purpose); not open.' },
];

export const toHonoPathPattern = (p: string) => p.replace(/\{([A-Za-z_]+)\}/g, ':$1');

function errorResponses(): Record<string, unknown> {
  return {
    400: { $ref: '#/components/responses/Invalid' }, 401: { $ref: '#/components/responses/Unauthorized' }, 404: { $ref: '#/components/responses/NotFound' },
    429: { $ref: '#/components/responses/RateLimited' }, 500: { $ref: '#/components/responses/ServerError' },
  };
}

/** The full OpenAPI document. `serverUrl` is the public address of the API (the request's origin). */
export function buildOpenApi(serverUrl = 'https://api.aipolicy.ai'): Record<string, unknown> {
  const paths: Record<string, Record<string, unknown>> = {};
  const seen = new Set<string>();
  for (const op of operations()) {
    const id = `${op.method} ${op.path}`;
    if (seen.has(id)) throw new Error(`openapi: duplicate operation ${id}`);
    seen.add(id);
    const hono = toHonoPathPattern(op.path);
    const download = op.method === 'get' && !!DOWNLOADS[op.path];
    const pathParams = [...op.path.matchAll(/\{([A-Za-z_]+)\}/g)].map((m) => ({ name: m[1], in: 'path', required: true, schema: { type: 'string' } }));
    const query = (op.query ?? []).map((p) => ({ name: p.name, in: p.in ?? 'query', required: !!p.required, ...(p.description ? { description: p.description } : {}), schema: p.schema ?? { type: 'string' } }));
    const media = op.produces ?? 'application/json';
    const ok = op.returns ? { content: { 'application/json': { schema: { $ref: `#/components/schemas/${op.returns}` } } } }
      : { content: { [media]: { schema: media.startsWith('application/json') ? { type: 'object' } : { type: 'string', ...(/xlsx|sheet|image/.test(media) ? { contentMediaType: media, contentEncoding: 'binary' } : {}) } } } };
    const operationId = `${op.method}_${hono.replace(/^\/v[12]\//, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/_+$/, '')}`;
    const dep = deprecationOf(op.method.toUpperCase(), hono);
    (paths[op.path] ??= {})[op.method] = {
      operationId, tags: [op.tag], summary: op.summary, ...(op.description ? { description: op.description } : {}),
      ...(dep ? { deprecated: true, 'x-deprecation': { announced: dep.announced, sunset: dep.sunset, replacement: dep.replacement ?? null, note: dep.note } } : {}),
      parameters: [...pathParams, ...query],
      ...(op.body ? { requestBody: { required: true, content: { 'application/json': { schema: op.body } } } } : {}),
      responses: { 200: { description: 'OK', ...ok }, ...errorResponses() },
      // Bulk downloads are free with a reader account (owner decision 4 of 8 Dec 2026): a reader session or a ticket.
      security: download ? [{ readerSession: [] }, { downloadTicket: [] }] : op.notes === 'reader' ? [{ readerSession: [] }] : [{}, { apiKey: [] }],
      ...(download ? { 'x-bulk-download': true } : {}),
    };
  }
  const tags = [...new Set(operations().map((o) => o.tag))].map((name) => ({ name }));
  return {
    openapi: OPENAPI_VERSION,
    info: {
      title: 'aipolicy public API', version: API_DESCRIPTION_VERSION, 'x-wording': 'approved',
      description: 'Read-only access to the published records of the aipolicy datasets and observatories, living databases updated monthly. Anonymous access needs no key. Bulk downloads (CSV, Excel, JSON, R) are free with a reader account (session token or download ticket), with rate limits. An optional API key (header X-API-Key, issued by aipolicy) gives its own, higher rate limits. Versioning, deprecation and the changelog: docs/API.md.',
      license: { name: 'CC BY 4.0 for aipolicy\'s own work; third-party content keeps its source\'s terms (see each dataset\'s licence)', url: 'https://creativecommons.org/licenses/by/4.0/' },
    },
    jsonSchemaDialect: 'https://spec.openapis.org/oas/3.1/dialect/base',
    servers: [{ url: serverUrl }],
    tags,
    paths,
    components: {
      securitySchemes: {
        apiKey: { type: 'apiKey', in: 'header', name: API_KEY_HEADER, description: 'Optional. Issued by aipolicy for high-volume or restricted use; per-key rate limits. An unknown, revoked or expired key is refused (401 invalid_api_key).' },
        readerSession: { type: 'http', scheme: 'bearer', description: 'Session token of a free reader account (POST /v1/account/login, then /v1/account/session).' },
        downloadTicket: { type: 'apiKey', in: 'query', name: 'ticket', description: 'A two-minute ticket for exactly one download address (POST /v1/account/download-ticket).' },
      },
      responses: {
        Invalid: { description: 'Invalid request (e.g. an unknown filter value: `{error: "invalid", field}`).', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        Unauthorized: { description: 'An invalid API key (`invalid_api_key`), or a reader-only request without a reader session.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        NotFound: { description: 'Not found, not published, or the dataset is not listed.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        RateLimited: { description: 'Too many requests (per client, or per API key).', headers: { 'Retry-After': { schema: { type: 'integer' } } }, content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        ServerError: { description: 'Server error.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
      },
      schemas: {
        Error: { type: 'object', required: ['error'], properties: { error: { type: 'string' }, field: { type: 'string' }, limit: { type: 'string' } } },
        Licence: { type: ['object', 'null'], properties: { id: { type: 'string' }, name: { type: ['string', 'null'] }, url: { type: ['string', 'null'] }, scope: { type: ['string', 'null'] } } },
        Citation: { type: ['object', 'null'], properties: { text: { type: 'string' }, version: { type: ['string', 'null'] }, data_as_of: { type: ['string', 'null'] }, accessed: { type: 'string' } } },
        Dataset: { type: 'object', required: ['id', 'name', 'status'], properties: {
          id: { type: 'string', description: 'Stable identifier of the dataset.' }, number: { type: ['integer', 'null'] }, name: { type: 'string' }, short_name: { type: ['string', 'null'] }, kind: { type: 'string' },
          status: { type: 'string' }, aggregate_only: { type: 'boolean' }, description: { type: ['string', 'null'] }, coverage: { type: ['string', 'null'] },
          update: { type: 'object', properties: { frequency: { type: ['string', 'null'] }, policy: { type: ['string', 'null'] }, next_update: { type: ['string', 'null'] },
            last_updated: { type: ['string', 'null'], description: 'The newest publication or approved update of the dataset.' }, stale: { type: 'boolean', description: 'The expected update is overdue by more than its grace period.' } } },
          version: { type: ['string', 'null'] }, data_as_of: { type: ['string', 'null'] }, records: { type: ['object', 'null'], additionalProperties: { type: ['integer', 'null'] } }, record_unit: { type: ['string', 'null'] },
          counted_at: { type: 'string' }, licence: { $ref: '#/components/schemas/Licence' }, citation: { $ref: '#/components/schemas/Citation' }, limitations: { type: 'array', items: { type: 'string' } },
          methodology_url: { type: ['string', 'null'] }, page_url: { type: ['string', 'null'] }, api_url: { type: ['string', 'null'] } } },
        DatasetList: { type: 'object', required: ['items', 'total'], properties: { items: { type: 'array', items: { $ref: '#/components/schemas/Dataset' } }, total: { type: 'integer' } } },
        DictionaryField: { type: 'object', required: ['name', 'label', 'type', 'description'], properties: { name: { type: 'string' }, label: { type: 'string' }, type: { type: 'string', enum: ['string', 'integer', 'number', 'boolean', 'array'] },
          format: { type: 'string', description: 'uri, date, date-time, partial-date (YYYY, YYYY-MM or YYYY-MM-DD), list (values separated by "; " in CSV), country-code, currency-code.' },
          description: { type: ['string', 'null'], description: 'The definition from the dataset\'s own codebook or definition; null where none exists.' },
          values: { type: 'array', items: { type: 'object', properties: { code: { type: 'string' }, label: { type: 'string' }, definition: { type: ['string', 'null'] } } } } } },
        Dictionary: { type: 'object', required: ['dataset', 'dictionary_version', 'tables'], properties: { dataset: { type: 'string' }, name: { type: 'string' }, dictionary_version: { type: 'string' }, licence: { $ref: '#/components/schemas/Licence' },
          tables: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, label: { type: 'string' }, downloads: { type: 'array', items: { type: 'string' } }, fields: { type: 'array', items: { $ref: '#/components/schemas/DictionaryField' } } } } } } },
        Snapshot: { type: 'object', required: ['version', 'created_at', 'checksum'], properties: { version: { type: 'string', description: 'Stable: the UTC day, with ".2", ".3" … for a later snapshot the same day.' }, created_at: { type: 'string', format: 'date-time' },
          data_as_of: { type: ['string', 'null'] }, row_counts: { type: 'object', additionalProperties: { type: ['integer', 'null'] } }, dictionary_version: { type: ['string', 'null'] },
          checksum: { type: 'string', pattern: '^sha256:[0-9a-f]{64}$' }, files: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, bytes: { type: 'integer' }, sha256: { type: 'string' }, format: { type: 'string' } } } }, manifest_url: { type: 'string' } } },
        SnapshotList: { type: 'object', required: ['dataset', 'items'], properties: { dataset: { type: 'string' }, items: { type: 'array', items: { $ref: '#/components/schemas/Snapshot' } } } },
        SnapshotManifest: { type: 'object', properties: { dataset: { type: 'string' }, name: { type: 'string' }, version: { type: 'string' }, created_at: { type: 'string' }, counts: { type: 'object' }, data_as_of: { type: ['string', 'null'] },
          dictionary_version: { type: ['string', 'null'] }, licence: { type: ['string', 'null'] }, record_unit: { type: ['string', 'null'] },
          records: { type: ['array', 'null'], description: 'Every published record: [identifier, time of its latest public change], sorted by identifier. null for an aggregate-only dataset.', items: { type: 'array', prefixItems: [{ type: 'string' }, { type: ['string', 'null'] }] } } } },
      },
    },
  };
}
