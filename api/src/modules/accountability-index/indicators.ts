// The aipolicy AI Accountability Index — pillars and indicators (Monday prompt of 7 Dec 2026, Phase 6;
// docs/INDEX-METHOD.md is the written method and must say the same as this file; METHOD_VERSION below).
//
// Every indicator is coded ONLY from aipolicy's own PUBLISHED records. Each one is a yes/no or a level between 0 and 1,
// never a raw count (a count favours big countries). Each source query below returns, per unit (a country, the EU, or a
// US state "US-XX"), the level that published records support and the records themselves (the evidence, linked):
//   * a "yes" source returns 1 (or 0.5 where the coding rule says "partly");
//   * a "no" source returns 0 — ONLY from a published record that states the absence: a duty on the state whose
//     deadline passed with no official notice found, a Remedy route reported unavailable, or a confirmed Governance
//     Implementation observation coded "no" (an official source states it). NO EVIDENCE MEANS NOT RECORDED, NEVER 0
//     (owner decision, 8 Dec 2026): a search that found nothing, and a provision missing from one coded law (other laws
//     of the jurisdiction may not be coded yet), are "not recorded";
//   * a "level" source returns a share between 0 and 1 (e.g. the share of due duties delivered on time).
// The indicator's value for a unit is the highest level any of its sources supports, with the records that gave it
// (Phase 6 check, finding 13: this is what the code does; the dates of the records are not compared). A unit without any such record is "not recorded": MISSING DATA NEVER COUNTS AS ZERO.
// One fact, one indicator (finding 8): no record or observation fills two indicators of the same pillar.
// EU law (owner decision, 8 Dec 2026): an EU regulation applies directly in every member state, so its coded provisions
// count for each member state's Rules pillar, marked "via EU law". United States: only federal measures count for the
// unit US; state laws count for their state (separate table) and are shown beside the US score as subnational activity.
//
// SQL only (boundary rule R1: no import of another dataset module). A table that does not exist on a database gives
// nothing (not recorded). Records of a database whose public pages are not live yet (ds_datasets.public = false) are
// not used, because every score must link to records anyone can open.
export const METHOD_VERSION = '1.1 (pilot, 8 Dec 2026)';
export const INDEX_NAME = 'aipolicy AI Accountability Index';
export const INDEX_QUESTION = 'When AI is used on people here, can it be seen, tested, challenged and corrected?';
/** A jurisdiction is scored only when at least this share of the indicators in EVERY pillar is recorded. */
export const THRESHOLD = 0.8;

export type PillarId = 'rules' | 'practice' | 'visible' | 'tested' | 'enforcement' | 'redress';
export interface Pillar { id: PillarId; n: number; name: string; measures: string; codedFrom: string }
export const PILLARS: readonly Pillar[] = [
  { id: 'rules', n: 1, name: 'Rules', measures: 'Binding rules on transparency, human oversight, the right to contest, prohibited uses and impact assessment', codedFrom: 'AI Law & Standards (article-by-article view: AI Law Provision Matrix); Governance Implementation (de jure, confirmed)' },
  { id: 'practice', n: 2, name: 'Rules in practice', measures: 'Regulator designated; deadlines met; guidance issued; duties on the state fulfilled', codedFrom: 'Rules in Practice Tracker (duties on the state, standards implementation); Governance Implementation (confirmed)' },
  { id: 'visible', n: 3, name: 'Visible systems', measures: 'Official algorithm register exists and is populated; impact assessments published; AI procurement findable', codedFrom: 'Global Algorithm Register; Impact Assessment Registry; Procurement; Governance Implementation (confirmed)' },
  { id: 'tested', n: 4, name: 'Tested systems', measures: 'Independent evaluations or audits published', codedFrom: 'AI Evaluation & Audit Database; Governance Implementation (confirmed)' },
  { id: 'enforcement', n: 5, name: 'Enforcement', measures: 'At least one regulator or court decision on AI; decisions published', codedFrom: 'AI Enforcement & Litigation Tracker; AI Law Provision Matrix; Governance Implementation (confirmed)' },
  { id: 'redress', n: 6, name: 'Redress', measures: 'A working complaint route for automated decisions; remedies documented', codedFrom: 'Where to turn; AI Remedy Database (Accountability & Remedy); Governance Implementation (confirmed)' },
];

export type SourceKind = 'yes' | 'no' | 'yes_no' | 'level';
export interface Source {
  /** what this source contributes, in plain words (the method page lists it) */
  label: string; kind: SourceKind;
  /** ds_datasets id whose public pages must be live for these records to count (null: always public) */
  dataset: string | null;
  /** a table that must exist */
  needs: string;
  /** returns j (unit), level (0..1), n (records), refs (jsonb array) */
  sql: string;
  /** a query answering `ok` (boolean): the public switch of a database outside ds_datasets (matrix, duties on the state) */
  gate?: string;
}
export interface Indicator {
  id: string; pillar: PillarId; name: string; question: string;
  /** the exact coding rule, in plain words */
  rule: string;
  /** source database(s), in plain words */
  database: string;
  /** "not recorded" handling */
  notRecorded: string;
  sources: Source[];
}

// ---------------------------------------------------------------- unit and query helpers
/** US states by name (Phase 6 check, findings 1, 2, 4): records name states in words ("Connecticut",
 *  "United States — California", "San Francisco, California"); the index needs "US-XX". */
export const US_STATES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia',
  FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine',
  MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada',
  NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon',
  PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia',
  WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
};
/** Country names as records write them where they differ from the countries table. */
const ALIASES: Record<string, string> = {
  'european union': 'EU', 'republic of korea': 'KR', 'korea': 'KR', 'korea, republic of': 'KR', 'uk': 'GB', 'great britain': 'GB', 'usa': 'US',
  'united states of america': 'US', "people's republic of china": 'CN', 'türkiye': 'TR', 'turkey': 'TR', 'russian federation': 'RU', 'viet nam': 'VN',
  'czech republic': 'CZ', 'the netherlands': 'NL',
};
const sqlStr = (v: string) => `'${v.replace(/'/g, "''")}'`;
const VALUES = (m: Record<string, string>, swap = false) => Object.entries(m).map(([k, v]) => `(${sqlStr(swap ? v.toLowerCase() : k)}, ${sqlStr(swap ? k : v)})`).join(', ');
/** The state named in a text ("United States — California", "San Francisco, California", "Connecticut", "Oregon (state
 *  court)"), as US-XX, or NULL. A trailing note in brackets is ignored. */
const STATE_OF = (e: string) => `(SELECT 'US-' || s.c FROM (VALUES ${VALUES(US_STATES, true)}) s(n, c)
    WHERE s.n = lower(btrim(regexp_replace(regexp_replace(regexp_replace(${e}, '\\s*\\([^)]*\\)\\s*$', ''), '^United States( of America)?\\s*[—–:-]\\s*', '', 'i'), '^.*,\\s*', ''))) LIMIT 1)`;
/** A jurisdiction written as a code or a name, as a unit code: a code as it is; "European Union" EU; a country by name
 *  (the countries table, then the aliases); "United States — <state>" the state. NULL when nothing matches. */
export const UNIT_OF_NAME = (e: string) => `(CASE WHEN ${e} ~ '^(US-[A-Z]{2}|[A-Z]{2}|EU)$' THEN ${e}
    WHEN ${e} ~* '^United States( of America)?\\s*[—–:-]' THEN ${STATE_OF(e)}
    ELSE coalesce((SELECT a.c FROM (VALUES ${VALUES(ALIASES)}) a(n, c) WHERE a.n = lower(btrim(${e})) LIMIT 1),
                  (SELECT k.code FROM countries k WHERE lower(k.name) = lower(btrim(${e})) LIMIT 1), ${STATE_OF(e)}) END)`;
/** A record's unit: "US-XX" where it names a US state (as a code or, for a US record, in words: such records count for
 *  the state, not for the United States as a country), else the country (ISO alpha-2 or EU). */
const UNIT = (country: string, jurisdiction: string) => `(CASE WHEN ${jurisdiction} ~ '^US-[A-Z]{2}$' THEN ${jurisdiction}
    WHEN ${country} = 'US' AND ${jurisdiction} IS NOT NULL AND ${STATE_OF(jurisdiction)} IS NOT NULL THEN ${STATE_OF(jurisdiction)} ELSE ${country} END)`;
/** An evidence link: the record, its aipolicy page, its official source and the quote behind it (finding 22; NULL: no quote recorded). */
const ref = (dataset: string, id: string, title: string, page: string, url: string, quote = 'NULL::text', extra = '') =>
  `jsonb_build_object('dataset', '${dataset}', 'id', ${id}, 'title', ${title}, 'page', ${page}, 'official_url', ${url}, 'quote', ${quote}${extra})`;
const firstSource = (o = 'o') => `(SELECT s.url FROM obs_sources s WHERE s.record_id = ${o}.id ORDER BY s.position LIMIT 1)`;
const firstQuote = (o = 'o') => `(SELECT s.quote FROM obs_sources s WHERE s.record_id = ${o}.id AND s.quote IS NOT NULL AND btrim(s.quote) <> '' ORDER BY s.position LIMIT 1)`;
/** The EU member states (ISO alpha-2): an EU regulation applies directly in each of them. */
export const EU_MEMBERS = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE'] as const;
/** An EU act that applies directly: a regulation, recognised by its official ELI address (eur-lex …/eli/reg/…). */
const EU_DIRECT = (url: string) => `(${url} ~* '^https?://eur-lex\\.europa\\.eu/eli/reg/')`;

/** A register source filed under "US" counts for the United States only at national (federal) level: state and local
 *  registers bind no federal body (owner decision, 8 Dec 2026). */
const US_FEDERAL_ONLY = (s: string) => `NOT (${s}.jurisdiction = 'US' AND lower(coalesce(${s}.level, '')) !~ '^national')`;

/** Published records of a database on the shared scaffold: one row per unit at the given level. */
function OBS(dataset: string, table: string, cond: string, o: { level?: string; url?: string } = {}): string {
  const lvl = o.level ?? '1';
  return `SELECT ${UNIT('o.country', 'o.jurisdiction')} AS j, (${lvl})::numeric AS level, count(*)::int AS n,
      jsonb_agg(${ref(dataset, 'o.id', 'o.title', `coalesce(d.page_url, '/') || 'record/?id=' || o.id`, `coalesce(${o.url ?? 'NULL::text'}, ${firstSource()})`, firstQuote())} ORDER BY o.id) AS refs
    FROM obs_records o JOIN ${table} x ON x.id = o.id JOIN ds_datasets d ON d.id = o.dataset
    WHERE o.dataset = '${dataset}' AND o.state = 'published' AND o.country IS NOT NULL AND (${cond})
    GROUP BY 1, 2`;
}
/** A share of the unit's published records (level = share meeting `good`), over the records meeting `base`. */
function OBS_SHARE(dataset: string, table: string, base: string, good: string, url?: string, min = 1): string {
  return `SELECT ${UNIT('o.country', 'o.jurisdiction')} AS j, round(avg(CASE WHEN (${good}) THEN 1 ELSE 0 END)::numeric, 4) AS level, count(*)::int AS n,
      jsonb_agg(${ref(dataset, 'o.id', 'o.title', `coalesce(d.page_url, '/') || 'record/?id=' || o.id`, `coalesce(${url ?? 'NULL::text'}, ${firstSource()})`, firstQuote())} ORDER BY o.id) AS refs
    FROM obs_records o JOIN ${table} x ON x.id = o.id JOIN ds_datasets d ON d.id = o.dataset
    WHERE o.dataset = '${dataset}' AND o.state = 'published' AND o.country IS NOT NULL AND (${base})
    GROUP BY 1 HAVING count(*) >= ${min}`;
}

const IN_FORCE = `('in_force','partially_applicable','fully_applicable','amended')`;
/** AI Law Provision Matrix: published cells of laws in force, coded article by article. present 1, partial 0.5 (the
 *  highest over the jurisdiction's coded laws in force). "Absent" in one coded law is NOT a 0 (finding 14): it does not
 *  show that the jurisdiction's binding law lacks the provision, because its other laws may not be coded yet; it is not
 *  recorded, like "unclear" and "not applicable". An EU regulation (directly applicable) also counts for every EU member
 *  state, marked "via EU law" (owner decision, 8 Dec 2026). A US state law counts for its state, never for the US. */
function LPM(keys: string[]): string {
  // A US law counts for the United States only when its jurisdiction is the United States itself (federal); a state law
  // counts for its state; a local law (a city or county, e.g. New York City) counts for no unit and is listed as
  // subnational activity beside the US score (owner decision, 8 Dec 2026: the US score uses federal measures only).
  const home = `(CASE WHEN r.country = 'US' THEN ${UNIT_OF_NAME('l.jurisdiction')} ELSE coalesce(${UNIT_OF_NAME('l.jurisdiction')}, r.country) END)`;
  return `SELECT u.j, (CASE c.value WHEN 'present' THEN 1 ELSE 0.5 END)::numeric AS level, count(*)::int AS n,
      jsonb_agg(${ref('law-provisions', `l.id || ':' || c.provision_key`, `l.short_name || ' (' || coalesce(c.articles, 'article not stated') || ')' || CASE WHEN u.via THEN ' (via EU law)' ELSE '' END`, `'/ai-law-provisions/?law=' || l.id`, 'coalesce(c.source_url, r.official_url)', 'c.quote', `, 'via', CASE WHEN u.via THEN 'EU law' END`)} ORDER BY l.id, c.provision_key) AS refs
    FROM lpm_cells c JOIN lpm_laws l ON l.id = c.law_id AND l.codebook_version = c.codebook_version
    JOIN intel_records r ON r.id = l.record_id
    CROSS JOIN LATERAL (SELECT ${home} AS j, false AS via
      UNION ALL SELECT m.c, true FROM (VALUES ${EU_MEMBERS.map((m) => `('${m}')`).join(', ')}) m(c) WHERE ${home} = 'EU' AND ${EU_DIRECT('r.official_url')}) u
    WHERE u.j IS NOT NULL AND c.state = 'published' AND c.value IN ('present','partial') AND c.provision_key IN (${keys.map((k) => `'${k}'`).join(', ')})
      AND r.state = 'published' AND r.deleted_at IS NULL AND r.status IN ${IN_FORCE}
    GROUP BY 1, 2`;
}

/** United States (owner decision, 8 Dec 2026): the US score uses federal measures only. State and local laws coded in
 *  the AI Law Provision Matrix (published, of the US but not federal) are shown beside it as "subnational activity":
 *  count and links. A local law (unit NULL, e.g. New York City) is listed but counts for no unit. */
export const US_SUBNATIONAL = `SELECT l.id, l.short_name AS title, ${UNIT_OF_NAME('l.jurisdiction')} AS unit, l.jurisdiction AS place, r.status,
    '/ai-law-provisions/?law=' || l.id AS page, r.official_url
  FROM lpm_laws l JOIN intel_records r ON r.id = l.record_id
  WHERE r.state = 'published' AND r.deleted_at IS NULL AND r.country = 'US' AND coalesce(${UNIT_OF_NAME('l.jurisdiction')}, '') <> 'US'
  ORDER BY l.jurisdiction, l.short_name`;

/** Governance Implementation: the latest CONFIRMED observation of an APPROVED indicator per jurisdiction.
 *  yes → 1; no (an official source states it) → 0; for a count, > 0 → 1 and 0 stated → 0. "No evidence found" is
 *  NOT recorded (owner decision, 8 Dec 2026: no evidence means not recorded, never 0; Phase 6 check, finding 7). */
function GOV(indicator: string, o: { count?: boolean } = {}): string {
  const lvl = o.count
    ? `CASE WHEN g.value_status = 'value' AND g.value_number > 0 THEN 1 WHEN g.value_status = 'value' AND g.value_number = 0 THEN 0 END`
    : `CASE WHEN g.value_status = 'value' AND g.value_code = 'yes' THEN 1 WHEN g.value_status = 'value' AND g.value_code = 'no' THEN 0 END`;
  return `SELECT g.jurisdiction AS j, (${lvl})::numeric AS level, 1 AS n,
      jsonb_build_array(${ref('governance-implementation', 'g.id::text', `i.name || ' (' || g.period || ')'`, `'/governance-implementation/jurisdiction/?code=' || g.jurisdiction`, 'g.source_url', 'g.evidence_quote')}) AS refs
    FROM (SELECT DISTINCT ON (g.jurisdiction) g.* FROM gov_observations g WHERE g.indicator_id = '${indicator}' AND g.review_state = 'confirmed'
          ORDER BY g.jurisdiction, g.period DESC, g.id DESC) g
    JOIN gov_indicators i ON i.id = g.indicator_id AND i.status = 'approved'
    WHERE (${lvl}) IS NOT NULL`;
}

/** Duties on the state: published delivery rows of published duties, per tracked unit, whose due date has passed. */
const SD_BASE = `FROM sd_delivery v JOIN sd_duties t ON t.id = v.duty_id JOIN sd_units u ON u.duty_id = v.duty_id AND u.unit_code = v.unit_code
    WHERE v.state = 'published' AND t.state = 'published' AND v.status NOT IN ('not_yet_due','not_assessed') AND coalesce(u.country, u.jurisdiction) IS NOT NULL`;
// 'self' units have no country: their jurisdiction is a name ("European Union", "Italy", "California") (finding 2)
const SD_UNIT = `(CASE WHEN u.country IS NOT NULL THEN ${UNIT('u.country', 'u.jurisdiction')} ELSE ${UNIT_OF_NAME('u.jurisdiction')} END)`;
const SD_REF = ref('state-duties', `v.duty_id || ':' || v.unit_code`, `t.what || ' (' || u.unit_name || ')'`, `'/ai-law-provisions/state-duties/law/?law=' || t.law_id`, 'coalesce(v.evidence_url, t.source_url)', 'v.evidence_quote');
/** A share over the duties on the state needs at least this many due, assessed duties (finding 8: one or two duties
 *  would carry the whole pillar); fewer: not recorded. */
export const MIN_DUTIES = 3;
const DELIVERED = `CASE WHEN v.status IN ('done','done_after_deadline','as_reported_by_commission') THEN 1 WHEN v.status = 'partly' THEN 0.5 ELSE 0 END`;
function SD_MAX(cond: string): string {
  return `SELECT ${SD_UNIT} AS j, (${DELIVERED})::numeric AS level, count(*)::int AS n, jsonb_agg(${SD_REF} ORDER BY v.duty_id) AS refs ${SD_BASE} AND (${cond}) GROUP BY 1, 2`;
}
function SD_SHARE(levelExpr: string, cond = 'true'): string {
  return `SELECT ${SD_UNIT} AS j, round(avg(${levelExpr})::numeric, 4) AS level, count(*)::int AS n, jsonb_agg(${SD_REF} ORDER BY v.duty_id) AS refs ${SD_BASE} AND (${cond}) GROUP BY 1 HAVING count(*) >= ${MIN_DUTIES}`;
}

/** Global Algorithm Register: official registers whose entries the Register holds (national or Union level 1,
 *  regional or local only 0.5). */
const REGISTER = `SELECT s.jurisdiction AS j, (CASE WHEN s.level IN ('national','supranational') THEN 1 ELSE 0.5 END)::numeric AS level, count(*)::int AS n,
    jsonb_agg(${ref('algorithm-register', 's.id', `s.name || ' (' || x.n || ' entries held)'`, `'/intelligence-hub/algorithm-register/country/?code=' || s.jurisdiction`, 's.url')} ORDER BY s.id) AS refs
  FROM algo_sources s JOIN LATERAL (SELECT count(*)::int AS n FROM algo_systems a WHERE a.source_id = s.id AND a.withdrawn_at IS NULL AND a.hidden_at IS NULL) x ON true
  WHERE s.kind = 'official_register' AND s.ingested AND s.url IS NOT NULL AND x.n > 0 AND s.jurisdiction ~ '^([A-Z]{2}|EU|US-[A-Z]{2})$'
    AND ${US_FEDERAL_ONLY('s')}
  GROUP BY 1, 2`;
/** The Register's coverage list (Phase 6 check, findings 5 and 9): an official register FOUND at national or Union level
 *  counts 1 with its URL, whether or not the Register holds its entries yet (our backlog is not the jurisdiction's).
 *  "None found" is aipolicy's own search, not an official statement: it is not recorded (missing data never counts as
 *  zero). A level is normalised ("national (federal; …)" is national); a missing level is not taken as national. */
const REGISTER_COVERAGE = `SELECT c.iso2 AS j, 1::numeric AS level, count(*)::int AS n,
    jsonb_agg(${ref('algorithm-register', `'coverage:' || c.id`, `coalesce(c.register_name, 'Register: ' || c.country)`, `'/intelligence-hub/algorithm-register/country/?code=' || c.iso2`, 'c.url')} ORDER BY c.id) AS refs
  FROM algo_coverage c WHERE c.iso2 ~ '^([A-Z]{2}|EU)$' AND c.result = 'found_not_ingested' AND c.url ~ '^https?://' AND lower(btrim(coalesce(c.level, ''))) ~ '^(national|supranational|union)'
  GROUP BY 1, 2`;
/** Share of the held register entries of a jurisdiction that state whether an impact assessment was made (Phase 6
 *  check, findings 6 and 21): only for official registers that publish an impact-assessment field (fields_available
 *  names "impact_assessment"), so the share measures the register, not our ingestion. The evidence is the register
 *  source record(s) with their official URL, never an aggregate without a source. */
const REGISTER_IA_SHARE = `WITH e AS (
    SELECT a.jurisdiction AS j, a.source_id, a.impact_assessment FROM algo_systems a JOIN algo_sources s ON s.id = a.source_id
    WHERE s.kind = 'official_register' AND s.url IS NOT NULL AND a.withdrawn_at IS NULL AND a.hidden_at IS NULL AND a.jurisdiction ~ '^([A-Z]{2}|EU|US-[A-Z]{2})$'
      AND jsonb_typeof(s.fields_available) = 'array' AND s.fields_available ? 'impact_assessment' AND ${US_FEDERAL_ONLY('s')})
  SELECT e.j, round(avg(CASE WHEN e.impact_assessment <> 'not_stated' THEN 1 ELSE 0 END)::numeric, 4) AS level, count(*)::int AS n,
    (SELECT jsonb_agg(${ref('algorithm-register', 's.id', `s.name || ' (register entries held)'`, `'/intelligence-hub/algorithm-register/country/?code=' || e.j`, 's.url')} ORDER BY s.id)
       FROM algo_sources s WHERE s.id IN (SELECT DISTINCT e2.source_id FROM e e2 WHERE e2.j = e.j)) AS refs
  FROM e GROUP BY e.j`;

/** E3 is a share of decided records: it needs at least this many (finding 8). */
export const MIN_DECISIONS = 3;
/** Phase 6 check, finding 11: a regulator or court "decided" a case = a final decision, a settlement, or a decision under
 *  appeal (preliminary findings, overturned and closed-without-finding records are not decisions on the case). */
const ENF_DECIDED = `x.decided_on IS NOT NULL AND x.procedural_status IN ('final_decision','under_appeal','settled')`;

const yes = (label: string, dataset: string | null, needs: string, sql: string): Source => ({ label, kind: 'yes', dataset, needs, sql });
const yesNo = (label: string, dataset: string | null, needs: string, sql: string): Source => ({ label, kind: 'yes_no', dataset, needs, sql });
const no = (label: string, dataset: string | null, needs: string, sql: string): Source => ({ label, kind: 'no', dataset, needs, sql }); void no;   // the "no source" form, kept for indicators that list none yet
const level = (label: string, dataset: string | null, needs: string, sql: string): Source => ({ label, kind: 'level', dataset, needs, sql });
const gov = (id: string, name: string, o: { count?: boolean } = {}) =>
  yesNo(`Governance Implementation ${id} "${name}" (confirmed; yes 1, an official source stating no 0; no evidence found: not recorded)`, 'governance-implementation', 'gov_observations', GOV(id, o));
const LPM_GATE = `SELECT coalesce((SELECT public_api FROM lpm_settings LIMIT 1), false) AS ok`;
const SD_GATE = `SELECT coalesce((SELECT public_api FROM sd_settings LIMIT 1), false) AS ok`;
const lpm = (keys: string[], what: string): Source => ({ ...yes(`AI Law Provision Matrix, ${what} (published cells of laws in force: present 1, partly 0.5; EU regulations also for each member state, via EU law)`, null, 'lpm_cells', LPM(keys)), gate: LPM_GATE });
const sd = (src: Source): Source => ({ ...src, gate: SD_GATE });

const NR_DEFAULT = 'Not recorded when no published record of the sources gives a level, including where a search found no evidence. Not recorded is never counted as 0: it lowers coverage, not the score.';

const INDICATORS_AS_WRITTEN: readonly Indicator[] = [
  // ------------------------------------------------------------------ 1. Rules
  { id: 'R1', pillar: 'rules', name: 'Transparency towards people affected', question: 'Does binding law require that people are told when AI is used on them?',
    rule: 'Highest level among the published Provision Matrix cells "transparency towards users" of the jurisdiction\'s coded laws in force (present 1, partly 0.5); otherwise a confirmed Governance Implementation value of GOV-PST-01 (yes 1, no 0). An EU regulation counts for every EU member state (via EU law); a US state law counts for its state, not for the United States, and a US local law (such as a New York City law) counts for no unit. A provision missing from one coded law is not recorded (other laws may not be coded yet).',
    database: 'AI Law & Standards (AI Law Provision Matrix); Governance Implementation', notRecorded: NR_DEFAULT,
    sources: [lpm(['transparency_users'], 'transparency towards users'), gov('GOV-PST-01', 'Duty for public bodies to disclose their use of algorithmic or AI systems')] },
  { id: 'R2', pillar: 'rules', name: 'Human oversight', question: 'Does binding law require human oversight of AI systems?',
    rule: 'Highest level among the published Provision Matrix cells "human oversight" of the coded laws in force; otherwise GOV-OVR-01 (yes 1, no 0). An EU regulation counts for every EU member state (via EU law); a US state law counts for its state, not for the United States, and a US local law (such as a New York City law) counts for no unit. A provision missing from one coded law is not recorded (other laws may not be coded yet).',
    database: 'AI Law & Standards (AI Law Provision Matrix); Governance Implementation', notRecorded: NR_DEFAULT,
    sources: [lpm(['human_oversight'], 'human oversight'), gov('GOV-OVR-01', 'Human oversight required for high-risk or automated decisions')] },
  { id: 'R3', pillar: 'rules', name: 'Right to explanation or to contest', question: 'Does binding law give people a right to an explanation, to contest, or to redress?',
    rule: 'Highest level among the published Provision Matrix cells "right to explanation", "complaint mechanism" and "redress" of the coded laws in force; otherwise GOV-CMP-01 (yes 1, no 0). An EU regulation counts for every EU member state (via EU law); a US state law counts for its state, not for the United States, and a US local law (such as a New York City law) counts for no unit. A provision missing from one coded law is not recorded (other laws may not be coded yet).',
    database: 'AI Law & Standards (AI Law Provision Matrix); Governance Implementation', notRecorded: NR_DEFAULT,
    sources: [lpm(['right_explanation', 'complaint_mechanism', 'redress'], 'right to explanation, complaint mechanism, redress'), gov('GOV-CMP-01', 'Right to explanation, human review or to contest an automated decision in law')] },
  { id: 'R4', pillar: 'rules', name: 'Prohibited uses', question: 'Does binding law prohibit some uses of AI?',
    rule: 'Highest level among the published Provision Matrix cells "prohibited practices" of the coded laws in force; otherwise GOV-OVR-03 (yes 1, no 0). An EU regulation counts for every EU member state (via EU law); a US state law counts for its state, not for the United States, and a US local law (such as a New York City law) counts for no unit. A provision missing from one coded law is not recorded (other laws may not be coded yet).',
    database: 'AI Law & Standards (AI Law Provision Matrix); Governance Implementation', notRecorded: NR_DEFAULT,
    sources: [lpm(['prohibited_practices'], 'prohibited practices'), gov('GOV-OVR-03', 'Prohibited AI practices defined in law')] },
  { id: 'R5', pillar: 'rules', name: 'Impact assessment required', question: 'Does binding law require an impact assessment before AI is used?',
    rule: 'Highest level among the published Provision Matrix cells "impact assessment" of the coded laws in force; otherwise GOV-IAS-01 (yes 1, no 0). An EU regulation counts for every EU member state (via EU law); a US state law counts for its state, not for the United States, and a US local law (such as a New York City law) counts for no unit. A provision missing from one coded law is not recorded (other laws may not be coded yet).',
    database: 'AI Law & Standards (AI Law Provision Matrix); Governance Implementation', notRecorded: NR_DEFAULT,
    sources: [lpm(['impact_assessment'], 'impact assessment'), gov('GOV-IAS-01', 'Required impact assessment of algorithmic or AI systems used by public bodies')] },

  // ------------------------------------------------------------------ 2. Rules in practice
  { id: 'P1', pillar: 'practice', name: 'Regulator designated', question: 'Has the body the law requires been designated?',
    rule: 'For published "authority designation" duties whose deadline has passed: delivered (on time, late, or as reported by the European Commission) 1, partly 0.5, no official notice found 0; the highest over the unit\'s duties. Otherwise GOV-INS-01 (yes 1, no 0).',
    database: 'Rules in Practice Tracker (duties on the state); Governance Implementation', notRecorded: `${NR_DEFAULT} Duties not yet due and duties not yet assessed are not counted.`,
    sources: [sd(yesNo('Duties on the state: authority designation, due and assessed', 'state-duties', 'sd_delivery', SD_MAX(`t.duty_type = 'authority_designation'`))), gov('GOV-INS-01', 'Competent authority for AI designated in law')] },
  { id: 'P2', pillar: 'practice', name: 'Deadlines met', question: 'Of the duties on the state that are due, what share was delivered on time?',
    rule: 'Share of the unit\'s published, due and assessed duties delivered on time ("done"); delivered late, partly (with a recorded delivery date) or no official notice found count 0; "as reported by the European Commission" and "partly" without a delivery date are left out (their timing is not stated). Needs at least 3 such duties; fewer: not recorded.',
    database: 'Rules in Practice Tracker (duties on the state)', notRecorded: `${NR_DEFAULT} A unit with no due, assessed duty is not recorded.`,
    sources: [sd(level('Duties on the state: share delivered on time', 'state-duties', 'sd_delivery', SD_SHARE(`CASE WHEN v.status = 'done' THEN 1 ELSE 0 END`, `v.status <> 'as_reported_by_commission' AND (v.status <> 'partly' OR v.delivered_on IS NOT NULL)`)))] },
  { id: 'P3', pillar: 'practice', name: 'Guidance issued', question: 'Has the guidance or implementing rules the law requires been issued?',
    rule: 'For published "guidance" and "implementing rules" duties that are due: delivered 1, partly 0.5, no official notice found 0; the highest over the unit\'s duties.',
    database: 'Rules in Practice Tracker (duties on the state)', notRecorded: NR_DEFAULT,
    sources: [sd(yesNo('Duties on the state: guidance and implementing rules, due and assessed', 'state-duties', 'sd_delivery', SD_MAX(`t.duty_type IN ('guidance','implementing_rules')`)))] },
  { id: 'P4', pillar: 'practice', name: 'Duties on the state fulfilled', question: 'Of all duties on the state that are due, how much has been delivered?',
    rule: 'Average over the unit\'s published, due and assessed duties: delivered (on time, late, or as reported by the European Commission) 1, partly 0.5, no official notice found 0. Needs at least 3 such duties; fewer: not recorded.',
    database: 'Rules in Practice Tracker (duties on the state)', notRecorded: NR_DEFAULT,
    sources: [sd(level('Duties on the state: share delivered', 'state-duties', 'sd_delivery', SD_SHARE(DELIVERED)))] },
  { id: 'P5', pillar: 'practice', name: 'Technical standard referenced', question: 'Is a technical standard for AI referenced in law or an official act?',
    rule: 'A published Standards Implementation record with an official reference and a kind of recognition 1; otherwise GOV-STD-01 (yes 1; an official source stating no 0).',
    database: 'Rules in Practice Tracker (standards implementation); Governance Implementation', notRecorded: NR_DEFAULT,
    sources: [yes('Standards implementation: standard referenced in law or an official act', 'standards-implementation', 'std_adoptions', OBS('standards-implementation', 'std_adoptions', `x.recognition_kind IS NOT NULL AND x.official_reference IS NOT NULL`, { url: 'x.official_reference_url' })),
      gov('GOV-STD-01', 'Technical standard for AI referenced in law or an official act')] },

  // ------------------------------------------------------------------ 3. Visible systems
  { id: 'V1', pillar: 'visible', name: 'Official algorithm register exists and is populated', question: 'Can the public look up which AI and algorithmic systems public bodies use?',
    rule: 'An official register at national or Union level 1, whether or not the Global Algorithm Register holds its entries yet (linked to the register); regional or local registers only 0.5 (registers of US states and cities do not count for the United States). Otherwise GOV-REG-01 (yes 1, no 0). aipolicy\'s own search that found no register is not recorded.',
    database: 'Global Algorithm Register; Governance Implementation', notRecorded: NR_DEFAULT,
    sources: [yes('Global Algorithm Register: official registers held', null, 'algo_sources', REGISTER), yes('Global Algorithm Register coverage list: official national register found (with its address)', null, 'algo_coverage', REGISTER_COVERAGE),
      gov('GOV-REG-01', 'Official public register of algorithmic or AI systems at national or Union level')] },
  { id: 'V2', pillar: 'visible', name: 'Register entries say whether an impact assessment was made', question: 'Do the register entries tell the public whether the system was assessed?',
    rule: 'Share of the jurisdiction\'s held official-register entries whose impact-assessment field is stated (not "not stated"), only for registers that publish an impact-assessment field (for the United States, federal registers only). Where no such register is held, the indicator does not apply and is not recorded.',
    database: 'Global Algorithm Register', notRecorded: NR_DEFAULT,
    sources: [level('Global Algorithm Register: share of entries stating an impact assessment', null, 'algo_systems', REGISTER_IA_SHARE)] },
  { id: 'V3', pillar: 'visible', name: 'Impact assessments published', question: 'Has at least one completed AI impact assessment been published?',
    rule: 'A published Impact Assessment Registry record of a completed assessment whose document or summary is published 1; otherwise GOV-IAS-03 (yes 1).',
    database: 'Impact Assessment Registry (Global Algorithm Register); Governance Implementation', notRecorded: NR_DEFAULT,
    sources: [yes('Impact Assessment Registry: completed assessment published', 'impact-assessments', 'ia_assessments', OBS('impact-assessments', 'ia_assessments', `x.completion_status = 'completed' AND x.document_availability IN ('published','summary_published') AND x.document_url IS NOT NULL`, { url: 'x.document_url' })),
      gov('GOV-IAS-03', 'Completed impact assessment published')] },
  { id: 'V4', pillar: 'visible', name: 'AI procurement findable', question: 'Can the public find what AI public bodies buy?',
    rule: 'A published procurement record of an AI contract award or tender, linked to its official notice, 1; otherwise GOV-PRC-02 (yes 1, an official source stating no 0).',
    database: 'Public AI Procurement Database; Governance Implementation', notRecorded: NR_DEFAULT,
    sources: [yes('Public AI Procurement Database: published contract or tender', 'public-procurement', 'ppr_contracts', OBS('public-procurement', 'ppr_contracts', `x.notice_url IS NOT NULL`, { url: 'x.notice_url' })),
      gov('GOV-PRC-02', 'Award of an AI-related public contract published')] },
  { id: 'V5', pillar: 'visible', name: 'Public bodies publish statements on their AI use', question: 'Do public bodies tell the public how they use AI?',
    rule: 'GOV-PST-02: yes 1, an official source stating no 0.',
    database: 'Governance Implementation', notRecorded: NR_DEFAULT,
    sources: [gov('GOV-PST-02', 'Public bodies publish statements on their AI use')] },

  // ------------------------------------------------------------------ 4. Tested systems
  { id: 'T1', pillar: 'tested', name: 'Independent evaluation or audit published', question: 'Has an independent evaluation or audit of an AI system been published?',
    rule: 'A published Evaluation & Audit record whose source states the evaluator is independent 1; otherwise GOV-IND-02 (yes 1, an official source stating no 0).',
    database: 'AI Evaluation & Audit Database; Governance Implementation', notRecorded: NR_DEFAULT,
    sources: [yes('Evaluation & Audit: independent evaluation published', 'evaluations', 'evo_evaluations', OBS('evaluations', 'evo_evaluations', `x.independence = 'independent_stated'`)),
      gov('GOV-IND-02', 'Audit or review of public-sector AI published by an independent body')] },
  { id: 'T2', pillar: 'tested', name: 'A public-sector system evaluated', question: 'Has an evaluation or audit of an AI system used by a public body been published?',
    rule: 'A published Evaluation & Audit record of a public-sector algorithm 1. (GOV-IND-02 counts for T1 only: one fact, one indicator.)',
    database: 'AI Evaluation & Audit Database', notRecorded: NR_DEFAULT,
    sources: [yes('Evaluation & Audit: public-sector system evaluated', 'evaluations', 'evo_evaluations', OBS('evaluations', 'evo_evaluations', `x.system_kind = 'public_sector_algorithm'`))] },
  { id: 'T3', pillar: 'tested', name: 'Public body for AI testing', question: 'Is there a public institute for AI safety, testing or evaluation?',
    rule: 'GOV-RES-02: yes 1, no 0.', database: 'Governance Implementation', notRecorded: NR_DEFAULT,
    sources: [gov('GOV-RES-02', 'Public institute for AI safety, testing or evaluation')] },
  { id: 'T4', pillar: 'tested', name: 'Independent oversight of public-sector AI', question: 'Does an independent body have a mandate over how public bodies use AI?',
    rule: 'GOV-IND-01: yes 1, no 0.', database: 'Governance Implementation', notRecorded: NR_DEFAULT,
    sources: [gov('GOV-IND-01', 'Independent body with a mandate over public-sector AI use')] },

  // ------------------------------------------------------------------ 5. Enforcement
  { id: 'E1', pillar: 'enforcement', name: 'Regulator decision on AI', question: 'Has a regulator decided at least one case concerning AI?',
    rule: 'A published Enforcement record of a regulatory action with a decision date and a final decision, a settlement or a decision under appeal 1; otherwise GOV-ENF-02 (yes 1).',
    database: 'AI Enforcement & Litigation Tracker; Governance Implementation', notRecorded: NR_DEFAULT,
    sources: [yes('Enforcement: regulatory decision', 'enforcement', 'enf_actions', OBS('enforcement', 'enf_actions', `x.action_type = 'regulatory' AND ${ENF_DECIDED}`, { url: 'x.official_decision_url' })),
      gov('GOV-ENF-02', 'Final decision by a regulator or court concerning an AI system published')] },
  { id: 'E2', pillar: 'enforcement', name: 'Court decision on AI', question: 'Has a court decided at least one case concerning AI?',
    rule: 'A published Enforcement record of litigation with a decision date and a final decision, a settlement or a decision under appeal 1.',
    database: 'AI Enforcement & Litigation Tracker', notRecorded: NR_DEFAULT,
    sources: [yes('Enforcement: court decision', 'enforcement', 'enf_actions', OBS('enforcement', 'enf_actions', `x.action_type = 'litigation' AND ${ENF_DECIDED}`, { url: 'x.official_decision_url' }))] },
  { id: 'E3', pillar: 'enforcement', name: 'Decisions published in full', question: 'Are the decisions published with their official text?',
    rule: 'Share of the unit\'s published, decided Enforcement records that link the official decision text (a press release or a third-party copy is not the official text). Needs at least 3 decided records; fewer: not recorded.',
    database: 'AI Enforcement & Litigation Tracker', notRecorded: NR_DEFAULT,
    sources: [level('Enforcement: share of decisions with the official decision text', 'enforcement', 'enf_actions', OBS_SHARE('enforcement', 'enf_actions', ENF_DECIDED, `x.official_decision_url IS NOT NULL`, 'x.official_decision_url', MIN_DECISIONS))] },
  { id: 'E4', pillar: 'enforcement', name: 'Power to sanction', question: 'Can breaches of AI rules be sanctioned?',
    rule: 'Highest level among the published Provision Matrix cells "penalties" of the coded laws in force; otherwise GOV-ENF-01 (yes 1, no 0). An EU regulation counts for every EU member state (via EU law); a US state law counts for its state, not for the United States, and a US local law (such as a New York City law) counts for no unit. A provision missing from one coded law is not recorded (other laws may not be coded yet).',
    database: 'AI Law Provision Matrix; Governance Implementation', notRecorded: NR_DEFAULT,
    sources: [lpm(['penalties'], 'penalties'), gov('GOV-ENF-01', 'Power to sanction breaches of AI rules')] },
  { id: 'E5', pillar: 'enforcement', name: 'Sanction imposed', question: 'Has a sanction been imposed in a case concerning AI?',
    rule: 'A published Enforcement record with a final decision and a sanction other than "none" 1; otherwise GOV-ENF-03 (a stated number above 0: 1; 0 stated: 0).',
    database: 'AI Enforcement & Litigation Tracker; Governance Implementation', notRecorded: NR_DEFAULT,
    sources: [yes('Enforcement: sanction imposed', 'enforcement', 'enf_actions', OBS('enforcement', 'enf_actions', `x.procedural_status IN ('final_decision','under_appeal','settled') AND x.sanction_type IS NOT NULL AND x.sanction_type <> 'none'`, { url: 'x.official_decision_url' })),
      gov('GOV-ENF-03', 'Sanctions imposed under AI-specific law (as stated)', { count: true })] },

  // ------------------------------------------------------------------ 6. Redress
  { id: 'D1', pillar: 'redress', name: 'Complaint route documented', question: 'Is there an official complaint route that covers automated decisions?',
    rule: 'A published Where to turn route 1; otherwise GOV-CMP-02 (yes 1, an official source stating no 0). (Remedy records count for D2 only: one fact, one indicator.)',
    database: 'Where to turn; Governance Implementation', notRecorded: NR_DEFAULT,
    sources: [yes('Where to turn: published route', 'where-to-turn', 'wtt_routes', OBS('where-to-turn', 'wtt_routes', `true`, { url: 'x.complaint_page_url' })),
      gov('GOV-CMP-02', 'Complaint route documented by an official body')] },
  { id: 'D2', pillar: 'redress', name: 'Route working in practice', question: 'Is a route for challenging automated decisions known to work?',
    rule: 'A published Remedy record whose practical status is "observed in use" 1, "documented procedure" 0.5, "reported unavailable" 0; the highest over the unit\'s records.',
    database: 'AI Remedy Database', notRecorded: NR_DEFAULT,
    sources: [yesNo('Remedy: practical status', 'accountability', 'acc_mechanisms', OBS('accountability', 'acc_mechanisms', `x.practical_status IN ('observed_in_use','documented_procedure','reported_unavailable')`,
      { level: `CASE x.practical_status WHEN 'observed_in_use' THEN 1 WHEN 'documented_procedure' THEN 0.5 ELSE 0 END`, url: 'x.practical_source' }))] },
  // D3 "Remedies documented" was removed in method 1.1 (Phase 6 check, finding 12): the Remedy Database can state that a
  // remedy exists but never that none exists, so the indicator could only be 1 or not recorded.
  { id: 'D4', pillar: 'redress', name: 'Complaints reported', question: 'Does a competent body report complaints about AI or automated decisions?',
    rule: 'GOV-CMP-03: a stated number above 0: 1; 0 stated: 0.',
    database: 'Governance Implementation', notRecorded: NR_DEFAULT,
    sources: [gov('GOV-CMP-03', 'Complaints about AI or automated decisions reported by a competent body', { count: true })] },
  { id: 'D5', pillar: 'redress', name: 'Data protection authority with powers over automated decisions', question: 'Is there an authority that can act on automated decisions about people?',
    rule: 'GOV-IND-03: yes 1, no 0.', database: 'Governance Implementation', notRecorded: NR_DEFAULT,
    sources: [gov('GOV-IND-03', 'Data protection authority with powers over automated decisions')] },
];

export const INDICATORS: readonly Indicator[] = INDICATORS_AS_WRITTEN;
export const indicatorsOf = (p: PillarId) => INDICATORS.filter((i) => i.pillar === p);
/** The number of recorded indicators a pillar needs (ceil(80 %)). */
export const needed = (p: PillarId) => Math.ceil(THRESHOLD * indicatorsOf(p).length - 1e-9);
