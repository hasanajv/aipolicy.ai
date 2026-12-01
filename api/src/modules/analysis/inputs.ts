// aipolicy 2.0, Phase 3, WP3.3 — the INPUTS of the Analysis engine: published records only, read by fixed queries.
//
// Every database loader joins ke_public_records (the one public filter of the Knowledge Engine, migration 286), so a record
// that is not published — a draft, a candidate, a hidden Register entry, a dataset that is not public (AI Models until the
// owner approves it) — never reaches a number. Two record types are public without being listed as databases and are read
// by their own public rule instead: observatory developments (loadDevelopments) and Research Publications
// (loadPublications; IA decision of 1 Dec 2026, methodology audit D4). "Published" means the record's state is published
// with a recorded approval; it does not mean a person reviewed each record one by one (DECISIONS, "Truthful verification
// wording", 1 Dec 2026). Rows are returned in a fixed order so the content
// hash of the inputs is stable. The Bias Registry is never read.
import type { Db } from '../../db.js';

const str = (v: unknown) => (v == null ? null : String(v));
const n = (v: unknown) => (v == null ? null : Number(v));

export interface LawRow { id: string; key: string; kind: string; subtype: string | null; status: string | null; binding: boolean | null; country: string | null; title: string; text: string;
  /** Title, original title and summary as written (not lower-cased): the observatories' keyword rules need the capitals. */
  fulltext?: string;
  adopted_on: string | null; in_force_on: string | null; introduced_on: string | null; published_on: string | null; url: string | null;
  /** The recorded entry-into-force date alone (the explorer's year_in_force filter reads this column, not the application date). */
  in_force_recorded?: string | null; announced_on?: string | null;
  /** State, province or city law: the unit named in the record's scope field ("Subnational: <unit>. …"), "" when the
   *  record is subnational but names none; null or absent for a national (federal) record. */
  subnational?: string | null }
export interface InstitutionRow { id: string; key: string; country: string | null; name: string; established_on: string | null; type?: string | null; url?: string | null }
export interface EnforcementRow { id: string; key: string; country: string | null; title: string; procedural_status: string | null; decided_on: string | null; date_key: string | null; sanction_type: string | null; sanction_amount: number | null; sanction_currency: string | null; url: string | null;
  other_countries?: string[]; year?: number | null }
export interface IncidentRow { id: string; key: string; country: string | null; title: string; date_key: string | null; legal_status: string | null; status_group: string | null; sector: string | null; system_type: string | null; url: string | null;
  other_countries?: string[]; year?: number | null }
export interface RegisterRow { id: string; jurisdiction: string | null; kind: string; start_date: string | null; start_year?: number | null }
export interface TechEdgeRow { id: string; technology: string }
export interface ObsRow { id: string; key: string; dataset: string; country: string | null; title: string; date: string | null; other_countries?: string[]; year?: number | null; url?: string | null }
export interface ModelRow { id: string; key: string; country: string | null; title: string; developer: string | null; announced_on: string | null; risks: string[] }
export interface GovObservationRow { id: string; indicator_id: string; jurisdiction: string; period: string; value_status: string; value_code: string | null; value_number: number | null; source_url?: string | null; unit?: string | null }
export interface GovIndicatorRow { id: string; name: string; dimension: string; value_type: string; status: string }
export interface CountryRow { code: string; name: string; kind: string; region: string | null }
/** A published observatory development (migration 310): the observatories' generic dated event, with its source. */
export interface DevelopmentRow { id: string; key: string; observatory: string; kind: string; country: string | null; other_countries: string[]; title: string; event_date: string | null;
  actors: string[]; source_url: string | null; source_publisher: string | null; evidence_status: string | null }
/** A published Research Publications record (public on /research-publications/; not listed in the Databases index). */
export interface PublicationRow { id: string; key: string; country: string | null; other_countries: string[]; year: number | null; title: string; date: string | null; url: string | null }
export interface GroupRow { code: string; name: string; kind: string; members: string[] }

export interface Inputs {
  law: LawRow[]; institutions: InstitutionRow[]; enforcement: EnforcementRow[]; incidents: IncidentRow[]; register: RegisterRow[]; tech_edges: TechEdgeRow[];
  obs: ObsRow[]; models: ModelRow[]; gov_observations: GovObservationRow[]; gov_indicators: GovIndicatorRow[]; countries: CountryRow[];
  developments: DevelopmentRow[]; groups: GroupRow[]; publications: PublicationRow[];
}
export type InputName = keyof Inputs;

/** Which inputs each output reads (its input hash covers exactly these). */
export const OUTPUT_INPUTS: Record<string, InputName[]> = {
  signals: ['law', 'enforcement', 'incidents', 'obs', 'models', 'developments'],
  early_warning: ['law', 'institutions', 'enforcement', 'incidents', 'register', 'tech_edges', 'obs', 'models'],
  benchmark: ['law', 'institutions', 'enforcement', 'incidents', 'register', 'obs', 'gov_observations', 'gov_indicators', 'countries'],
  effectiveness: ['law', 'institutions', 'enforcement', 'incidents', 'obs', 'gov_observations', 'countries'],
  policy_tech_gap: ['law', 'incidents', 'register', 'tech_edges', 'models', 'countries'],
  comparison: ['law', 'institutions', 'enforcement', 'incidents', 'register', 'obs', 'gov_observations', 'gov_indicators', 'countries', 'developments', 'groups', 'publications'],
  timelines: ['law', 'institutions', 'enforcement', 'incidents', 'obs', 'models', 'developments', 'countries'],
  trends: ['law', 'institutions', 'enforcement', 'incidents', 'register', 'obs', 'developments', 'countries', 'groups', 'publications'],
};

/** The catalogue statuses under which an unlisted record type is served: neither planned nor retired (the observatories'
 *  rule, trackers/query.ts SERVED_STATUS_SQL; methodology audit D3). */
const SERVED_STATUS = `dd.status NOT IN ('planned','retired')`;
const arr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').map(String).sort() : []);
const int = (v: unknown) => (v == null || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);

export async function loadInputs(db: Db): Promise<Inputs> {
  const q = async <T>(sql: string, map: (r: any) => T) => (await db.query<any>(sql)).rows.map(map);
  const law = await q(`SELECT r.id::text AS id, p.record_key AS key, r.kind, r.subtype, r.status, r.binding, r.country, r.title,
      lower(concat_ws(' ', r.title, r.original_title, r.summary)) AS text, concat_ws(' ', r.title, r.original_title, r.summary) AS fulltext, r.adopted_on, coalesce(r.in_force_on, r.applicable_on) AS in_force_on,
      r.in_force_on AS in_force_recorded, r.announced_on, coalesce(r.introduced_on, r.announced_on) AS introduced_on, r.published_on, r.official_url AS url,
      CASE WHEN r.scope LIKE 'Subnational:%' THEN coalesce(nullif(btrim(substring(r.scope from '^Subnational: ([^.]*)')), 'unit not named'), '') END AS subnational
    FROM intel_records r JOIN ke_public_records p ON p.record_key = 'intel_records:' || r.id::text ORDER BY r.id`,
  (r): LawRow => ({ id: r.id, key: r.key, kind: r.kind, subtype: str(r.subtype), status: str(r.status), binding: r.binding, country: str(r.country), title: r.title, text: r.text ?? '', fulltext: r.fulltext ?? '',
    adopted_on: str(r.adopted_on), in_force_on: str(r.in_force_on), introduced_on: str(r.introduced_on), published_on: str(r.published_on), url: str(r.url),
    in_force_recorded: str(r.in_force_recorded), announced_on: str(r.announced_on), ...(r.subnational != null ? { subnational: String(r.subnational) } : {}) }));
  const institutions = await q(`SELECT i.id::text AS id, p.record_key AS key, i.country, i.name, i.established_on, i.type, i.website
    FROM intel_institutions i JOIN ke_public_records p ON p.record_key = 'intel_institutions:' || i.id::text ORDER BY i.id`,
  (r): InstitutionRow => ({ id: r.id, key: r.key, country: str(r.country), name: r.name, established_on: str(r.established_on), type: str(r.type), url: str(r.website) }));
  const enforcement = await q(`SELECT o.id, p.record_key AS key, o.country, o.other_countries, o.year, o.title, e.procedural_status, e.decided_on, o.date_key, e.sanction_type, e.sanction_amount, e.sanction_currency,
      coalesce(e.official_decision_url, (SELECT s.url FROM obs_sources s WHERE s.record_id = o.id ORDER BY (s.role = 'establishes_status') DESC, s.position LIMIT 1)) AS url
    FROM obs_records o JOIN enf_actions e ON e.id = o.id JOIN ke_public_records p ON p.record_key = 'obs_records:' || o.id ORDER BY o.id`,
  (r): EnforcementRow => ({ id: r.id, key: r.key, country: str(r.country), title: r.title, procedural_status: str(r.procedural_status), decided_on: str(r.decided_on), date_key: str(r.date_key),
    sanction_type: str(r.sanction_type), sanction_amount: n(r.sanction_amount), sanction_currency: str(r.sanction_currency), url: str(r.url), other_countries: arr(r.other_countries), year: int(r.year) }));
  const incidents = await q(`SELECT c.id, p.record_key AS key, c.country, c.other_countries, c.year, c.title, coalesce(nullif(c.date_key, ''), c.date_start) AS date_key, c.legal_status, c.status_group, c.sector, c.system_type,
      coalesce(c.status_source_url, (SELECT s.url FROM im_sources s WHERE s.case_id = c.id ORDER BY s.position LIMIT 1)) AS url
    FROM im_cases c JOIN ke_public_records p ON p.record_key = 'im_cases:' || c.id ORDER BY c.id`,
  (r): IncidentRow => ({ id: r.id, key: r.key, country: str(r.country), title: r.title, date_key: str(r.date_key), legal_status: str(r.legal_status), status_group: str(r.status_group),
    sector: str(r.sector), system_type: str(r.system_type), url: str(r.url), other_countries: arr(r.other_countries), year: int(r.year) }));
  const register = await q(`SELECT a.id, a.jurisdiction, a.kind, a.start_date, a.start_year FROM algo_systems a JOIN ke_public_records p ON p.record_key = 'algo_systems:' || a.id ORDER BY a.id`,
    (r): RegisterRow => ({ id: r.id, jurisdiction: str(r.jurisdiction), kind: r.kind, start_date: str(r.start_date), start_year: int(r.start_year) }));
  // The technology a register states for an entry (stated edges of the graph, rule "technology"); public entries only.
  const tech_edges = await q(`SELECT e.subject_id AS id, t.name AS technology FROM ke_edges e JOIN ent_entities t ON t.id = e.to_id
      JOIN ke_public_records p ON p.record_key = 'algo_systems:' || e.subject_id
    WHERE e.gone_at IS NULL AND e.relation = 'USES_TECHNOLOGY' AND e.subject_type = 'algo_systems' AND e.to_type = 'ent_entities' ORDER BY e.subject_id, t.name`,
  (r): TechEdgeRow => ({ id: r.id, technology: r.technology }));
  // Observatory records on the shared scaffold (Impact Assessments, Evaluations, Accountability, Standards Implementation);
  // the date is each dataset's own date of the event (report published, assessment published, standard effective).
  const obs = await q(`SELECT o.id, p.record_key AS key, o.dataset, o.country, o.other_countries, o.year, o.title,
      coalesce(nullif(evo.published_on, ''), nullif(ia.published_on, ''), nullif(ia.assessed_on, ''), nullif(std.effective_on, ''), o.date_key) AS date,
      (SELECT s.url FROM obs_sources s WHERE s.record_id = o.id ORDER BY s.position LIMIT 1) AS url
    FROM obs_records o JOIN ke_public_records p ON p.record_key = 'obs_records:' || o.id
    LEFT JOIN evo_evaluations evo ON o.record_type = 'evo_evaluations' AND evo.id = o.id
    LEFT JOIN ia_assessments ia ON o.record_type = 'ia_assessments' AND ia.id = o.id
    LEFT JOIN std_adoptions std ON o.record_type = 'std_adoptions' AND std.id = o.id
    WHERE o.dataset IN ('impact-assessments', 'evaluations', 'accountability', 'standards-implementation') ORDER BY o.id`,
  (r): ObsRow => ({ id: r.id, key: r.key, dataset: r.dataset, country: str(r.country), title: r.title, date: str(r.date), other_countries: arr(r.other_countries), year: int(r.year), url: str(r.url) }));
  // AI models (Frontier AI observatory, migration 290): only once the dataset is public; until then this list is empty.
  const models = await q(`SELECT o.id, p.record_key AS key, o.country, o.title, m.developer_name, m.announced_on, m.risks_stated
    FROM obs_records o JOIN aim_models m ON m.id = o.id JOIN ke_public_records p ON p.record_key = 'obs_records:' || o.id ORDER BY o.id`,
  (r): ModelRow => ({ id: r.id, key: r.key, country: str(r.country), title: r.title, developer: str(r.developer_name), announced_on: str(r.announced_on), risks: r.risks_stated ?? [] }));
  const gov_observations = await q(`SELECT g.id::text AS id, g.indicator_id, g.jurisdiction, g.period, g.value_status, g.value_code, g.value_number, g.source_url, g.value_currency
    FROM gov_public_observations g JOIN ke_public_records p ON p.record_key = 'gov_observations:' || g.id::text ORDER BY g.indicator_id, g.jurisdiction, g.period, g.id`,
  (r): GovObservationRow => ({ id: r.id, indicator_id: r.indicator_id, jurisdiction: r.jurisdiction, period: String(r.period), value_status: r.value_status, value_code: str(r.value_code), value_number: n(r.value_number),
    source_url: str(r.source_url), unit: str(r.value_currency) }));
  const gov_indicators = await q(`SELECT id, name, dimension, value_type, status FROM gov_indicators ORDER BY id`,
    (r): GovIndicatorRow => ({ id: r.id, name: r.name, dimension: r.dimension, value_type: r.value_type, status: r.status }));
  const countries = await q(`SELECT code, name, kind, region FROM countries WHERE kind IN ('country', 'supranational') ORDER BY code`,
    (r): CountryRow => ({ code: r.code, name: r.name, kind: r.kind, region: str(r.region) }));
  const developments = await loadDevelopments(db);
  const publications = await loadPublications(db);
  const groups = await q(`SELECT g.code, g.name, g.kind, coalesce(array_agg(m.country ORDER BY m.country) FILTER (WHERE m.country IS NOT NULL), '{}') AS members
    FROM intel_groups g LEFT JOIN intel_group_members m ON m.group_code = g.code GROUP BY g.code, g.name, g.kind ORDER BY g.code`,
  (r): GroupRow => ({ code: r.code, name: r.name, kind: r.kind, members: arr(r.members) }));
  return { law, institutions, enforcement, incidents, register, tech_edges, obs, models, gov_observations, gov_indicators, countries, developments, groups, publications };
}

/**
 * Observatory developments (migration 310; the observatories engineer's record type, read-only here). The PUBLIC rule is
 * the observatories' own (modules/observatories/trackers/query.ts, mode 'public', SERVED_STATUS_SQL): obs_records.state =
 * 'published' and the dataset neither planned nor retired. The dataset is deliberately not "listed" as a database
 * (ds_datasets.public = false), so it is not in ke_public_records; its records are public on the observatory pages once
 * published (each with a recorded approval: a person's review, or the first release's AI check — not always a person's
 * reading). A database without the table (an older schema) gives none.
 */
export async function loadDevelopments(db: Db): Promise<DevelopmentRow[]> {
  const has = (await db.query<{ t: string | null }>(`SELECT to_regclass('obd_developments')::text AS t`)).rows[0]?.t;
  if (!has) return [];
  return (await db.query<any>(`SELECT o.id, o.title, o.country, o.other_countries, t.observatory, t.kind, t.event_date, t.actors, t.source_url, t.source_publisher, t.evidence_status
    FROM obs_records o JOIN obd_developments t ON t.id = o.id JOIN ds_datasets dd ON dd.id = o.dataset AND ${SERVED_STATUS}
    WHERE o.dataset = 'observatory-developments' AND o.state = 'published' ORDER BY o.id`)).rows
    .map((r): DevelopmentRow => ({ id: r.id, key: `obs_records:${r.id}`, observatory: r.observatory, kind: r.kind, country: str(r.country), other_countries: arr(r.other_countries), title: r.title,
      event_date: str(r.event_date), actors: Array.isArray(r.actors) ? r.actors.map(String) : [], source_url: str(r.source_url), source_publisher: str(r.source_publisher), evidence_status: str(r.evidence_status) }));
}

/**
 * Research Publications (migration 290; IA decision of 1 Dec 2026, methodology audit D4): the dataset is NOT listed in the
 * Databases index (ds_datasets.public = false: it is shown through the AI Research observatory's paper tracker and its own
 * page /research-publications/), so it is not in ke_public_records. Its PUBLISHED records are public there and in search,
 * and are counted in Compare and Trends — only when at least one record is published (tools.ts). Same public rule as the
 * database's own list (GET /v1/research-publications/records). A database without the table gives none.
 */
export async function loadPublications(db: Db): Promise<PublicationRow[]> {
  const has = (await db.query<{ t: string | null }>(`SELECT to_regclass('rp_publications')::text AS t`)).rows[0]?.t;
  if (!has) return [];
  return (await db.query<any>(`SELECT o.id, o.title, o.country, o.other_countries, o.year, o.date_key, (SELECT s.url FROM obs_sources s WHERE s.record_id = o.id ORDER BY s.position LIMIT 1) AS url
    FROM obs_records o JOIN rp_publications t ON t.id = o.id JOIN ds_datasets dd ON dd.id = o.dataset AND ${SERVED_STATUS}
    WHERE o.dataset = 'research-publications' AND o.state = 'published' ORDER BY o.id`)).rows
    .map((r): PublicationRow => ({ id: r.id, key: `obs_records:${r.id}`, country: str(r.country), other_countries: arr(r.other_countries), year: int(r.year), title: r.title, date: str(r.date_key), url: str(r.url) }));
}

export const inputCounts = (i: Inputs, names: InputName[]) => Object.fromEntries(names.map((k) => [k, i[k].length]));
