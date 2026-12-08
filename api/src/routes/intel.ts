// Public Intelligence Hub API (/v1/intel). Read-only except Ask and report generation; only published, verified
// records are ever returned. Responses are cacheable for a few minutes.
import { Hono } from 'hono';
import { z } from 'zod';
import { diffWords } from 'diff';
import type { Deps, Env } from '../app.js';
import { hit } from '../ratelimit.js';
import type { Db } from '../db.js';
import { KINDS, SUBTYPES, LEGAL_STATUSES, POLICY_STATUSES, CONSULTATION_STATUSES, CASE_STATUSES, AGREEMENT_STATUSES, SECTORS, THEMES, GROUPS, COMPARE_REGIONS, DEVELOPMENT_CATEGORIES,
  INSTITUTION_TYPES, FINDINGS, DIMENSIONS, GRADES, LANGUAGES, flagOf, statusesFor, type Kind } from '../intel/taxonomy.js';
import { overview, countryFeatures, coverage, compareCountries, compareRegions, compareProfiles, COMPARE_PROFILE_DEFINITIONS, convergence, trends, graph, calendar, implementationTracker, METHODOLOGY, STAGES } from '../intel/stats.js';
import { searchAll, type Filters } from '../intel/search.js';
import { monthlySettings, nextScheduled } from '../intel/monthly.js';
import { buildReport, reportDocx } from '../intel/assist.js';
import { askHandler } from './research-assistant.js';
import { readBudget } from '../ai/budget.js';
import { publicReviewState } from '../intel/review.js';
import { publicStatusBrief } from '../intel/status-brief.js';
import { publicVerification } from '../modules/evidence/verification.js';
import { publicLegalTimeline } from '../intel/change-monitor.js';
import { datasetName, datasetTerms, licenceLink, liveFacts } from '../modules/publishing/datasets.js';
import { exportFilters, rPackage, zipResponseHeaders } from '../modules/publishing/r-package.js';
import { buildDataset } from '../intel/export-workbook.js';
import { fieldsFor } from './dictionary.js';
import { computeVisibility, omitHidden, type Visibility } from '../modules/publishing/field-visibility.js';
import { LAW_DEVELOPMENT_FIELDS, LAW_INSTITUTION_FIELDS, LAW_RECORD_FIELDS } from '../intel/public-fields.js';
import { PUB, PRE, APPLIES, ADOPTED_ONLY, LAW_IN_FORCE, DRAFT, POLICY, recordClass, legalStage, publicBinding, earliestYear, eventWithin, isEuRegulation, sqlIn as inList } from '../intel/classify.js';

const jsonCell = (v: unknown) => (v == null ? null : Array.isArray(v) ? v : v instanceof Date ? v.toISOString() : v);
const PAGE = 25;
const SECTION_CAP = 12;   // records per section on a country profile; the explorer lists the rest, page by page

// ---------------------------------------------------------------- verification: the public vocabulary
// The latest decision of the verification engine is stored on each record (migration 028). These are the labels and
// definitions shown to readers. A record without a decision is "not yet verified against the primary source".
const VERIFICATION_OUTCOMES: Record<string, { label: string; definition: string; group: 'verified' | 'partial' | 'unresolved' | 'other' }> = {
  verified_primary:   { group: 'verified',   label: 'Verified against a primary source', definition: 'An official primary source (the official text or the issuing body\'s own page) was retrieved and identified, and passages found in it support the recorded facts.' },
  verified_multiple:  { group: 'verified',   label: 'Verified by several independent sources', definition: 'Two or more independent retrieved sources agree on the title and the legal status, but no official primary text has confirmed all of it.' },
  partially_verified: { group: 'partial',    label: 'Partially verified', definition: 'Retrieved sources support that the instrument exists, but not everything recorded about it (typically its legal status) has been confirmed.' },
  secondary_only:     { group: 'partial',    label: 'Secondary sources only', definition: 'Only secondary sources (an international organisation, research or media) support the record; no primary official source has been checked successfully.' },
  access_blocked:     { group: 'unresolved', label: 'Source could not be accessed', definition: 'The source refused automated access or required a login. Nothing could be checked, so nothing is confirmed.' },
  broken_link:        { group: 'unresolved', label: 'Source link broken', definition: 'The recorded source address no longer returns the document.' },
  contradicted:       { group: 'unresolved', label: 'Contradicted by a source', definition: 'A retrieved source states something different from the record. The record is under review.' },
  outdated:           { group: 'unresolved', label: 'Outdated', definition: 'A retrieved source shows the record no longer describes the current situation (for example a later amendment or repeal).' },
  unable_to_verify:   { group: 'unresolved', label: 'Could not be verified', definition: 'Sources were retrieved, but none of them states the recorded facts.' },
  not_applicable:     { group: 'other',      label: 'Verification not applicable', definition: 'The record is of a kind that has no primary text to check against.' },
};
const NOT_VERIFIED = { code: 'not_verified', label: 'Not yet verified against the primary source', definition: 'No verification decision has been recorded for this record. It is shown as recorded from its listed sources and should be treated as under review.' };
// "Verified against a primary source" means exactly that one outcome. VERIFIED also includes agreement of several
// independent sources without a primary text; it is used for the developments feed and the "any verified outcome" filter.
const PRIMARY = ['verified_primary'];
const VERIFIED = Object.entries(VERIFICATION_OUTCOMES).filter(([, v]) => v.group === 'verified').map(([k]) => k);
const UNRESOLVED = Object.entries(VERIFICATION_OUTCOMES).filter(([, v]) => v.group === 'unresolved').map(([k]) => k);
const outcomeLabel = (o: string | null | undefined) => (o ? VERIFICATION_OUTCOMES[o]?.label ?? o.replace(/_/g, ' ') : NOT_VERIFIED.label);
const SOURCE_TIERS: Record<string, { label: string; definition: string }> = {
  1: { label: 'Tier 1 — primary official source', definition: 'The body that made or holds the instrument: official gazette, parliament, government, regulator, court.' },
  2: { label: 'Tier 2 — international organisation', definition: 'Intergovernmental organisations and their policy observatories (for example the OECD, UNESCO, the Council of Europe).' },
  3: { label: 'Tier 3 — reputable secondary source', definition: 'Academic and research institutions, established legal publishers, major news organisations.' },
  4: { label: 'Tier 4 — other source', definition: 'Any other source. Used to find developments, never to establish legal status.' },
};
const CHECK_OUTCOMES: Record<string, string> = {
  supports: 'Supports the record', partly_supports: 'Supports part of the record', does_not_support: 'Does not state the recorded facts', contradicts: 'Contradicts the record',
  retrieved_not_assessed: 'Retrieved, not yet assessed', access_blocked: 'Access blocked', broken_link: 'Broken link', error: 'Could not be retrieved',
};

// ---------------------------------------------------------------- implementation state (evidence only, never a percentage)
// Derived from published milestones and implementation updates of the record. Without either: "not assessed".
const MS = (cond: string) => `EXISTS (SELECT 1 FROM intel_milestones m WHERE m.record_id = r.id AND m.state = 'published' AND ${cond})`;
const UP = (cond: string) => `EXISTS (SELECT 1 FROM intel_implementation u WHERE u.record_id = r.id AND u.state = 'published' AND ${cond})`;
const IMPL = `(CASE WHEN ${MS(`m.status IN ('delayed','missed')`)} OR ${UP(`u.kind = 'delay'`)} THEN 'delayed'
  WHEN ${MS(`m.status = 'met'`)} AND NOT ${MS(`m.status = 'scheduled'`)} THEN 'completed'
  WHEN ${MS(`m.status = 'met'`)} OR ${UP('true')} THEN 'in_progress'
  WHEN ${MS(`m.status = 'scheduled'`)} THEN 'planned'
  ELSE 'not_assessed' END)`;
const IMPLEMENTATION_STATES: Record<string, { label: string; definition: string }> = {
  planned:      { label: 'Planned', definition: 'Milestones are scheduled; none has been confirmed as met and no implementation step is recorded.' },
  in_progress:  { label: 'In progress', definition: 'At least one implementation step or met milestone is recorded, and further milestones are scheduled or open.' },
  completed:    { label: 'Completed', definition: 'Every recorded milestone has been confirmed as met and none is still scheduled.' },
  delayed:      { label: 'Delayed', definition: 'A milestone is recorded as delayed or missed, or a delay has been recorded as an implementation step.' },
  not_assessed: { label: 'Not assessed', definition: 'No milestone or implementation step has been recorded. This says nothing about whether the instrument is being implemented.' },
};
// Formula-safe (full explorer, 2 Dec 2026): a cell a spreadsheet would read as a formula gets an apostrophe BEFORE it is
// quoted, so a value with a comma or a quote is guarded too (it used to be quoted unguarded).
const csvCell = (v: unknown) => { let x = v == null ? '' : Array.isArray(v) ? v.join('; ') : v instanceof Date ? v.toISOString() : String(v); if (/^[=+\-@\t\r]/.test(x) && !/^[+-]?[\d.,]+$/.test(x)) x = `'${x}`; return /[",\n\r]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
const codes = (s?: string) => (s ? s.split(',').map((x) => x.trim().toUpperCase()).filter((x) => /^([A-Z]{2}|EU|INT)$/.test(x)).slice(0, 40) : []);
const list = (s?: string, re = /^[a-z_]{2,40}$/) => (s ? s.split(',').map((x) => x.trim()).filter((x) => re.test(x)).slice(0, 20) : []);
const isDate = (s?: string) => (s && /^\d{4}(-\d{2}(-\d{2})?)?$/.test(s) ? s : undefined);
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
/** A state, province or city law (usability review 1 Dec 2026): the unit named in the record's own scope field, which the
 *  import writes as "Subnational: <unit>. …" from the source snapshot's level and subnational_unit (intel/snapshot.ts).
 *  Null for a national record; "" when the record is subnational but names no unit. Nothing is inferred from elsewhere. */
const SUBNATIONAL = `CASE WHEN r.scope LIKE 'Subnational:%' THEN coalesce(nullif(btrim(substring(r.scope from '^Subnational: ([^.]*)')), 'unit not named'), '') END AS subnational`;
const LIST_COLS = `r.id, r.kind, r.subtype, r.country, c.name AS country_name, c.slug AS country_slug, r.title, r.original_title, r.original_language, r.status, r.ai_relation, r.binding,
  r.announced_on, r.introduced_on, r.adopted_on, r.published_on, r.in_force_on, r.applicable_on, r.summary, r.sectors, r.themes, r.evidence_grade, r.confidence, r.verification, r.last_verified_at, r.updated_at,
  r.verification_outcome, r.verification_at, ${IMPL} AS implementation_state, i.name AS institution_name, ${SUBNATIONAL}`;

/** The live statistics of the landing page: one definition per figure, shown to readers next to the number. */
const STAT_DEFS: Record<string, { label: string; definition: string; of: string }> = {
  jurisdictions: { label: 'Jurisdictions with published records', of: 'jurisdictions in the database', definition: 'Jurisdictions (countries and the European Union) with at least one published record. A jurisdiction without a record may still have AI governance that has not been recorded yet.' },
  strategies: { label: 'National AI strategies and action plans', of: 'published records', definition: 'Published policy records of type national AI strategy or national AI action plan, at any recorded status (in preparation, adopted, expired).' },
  laws_in_force: { label: 'Laws and regulations in force', of: 'published legal records', definition: 'Published legal records (laws, regulations, decrees, orders, binding decisions, provisions in wider laws) whose recorded status is in force, partially applicable, fully applicable or amended. Drafts, bills, guidance and standards are not counted.' },
  drafts: { label: 'Draft instruments', of: 'published legal records', definition: 'Published legal records whose recorded status is announced, under consultation, drafted, introduced or under legislative review. A draft is never counted or shown as law.' },
  institutions: { label: 'Institutions', of: '', definition: 'Published institution records: ministries, regulators, AI offices, committees and other bodies with a recorded role in AI governance.' },
  updated_this_month: { label: 'Records updated this month', of: 'published records', definition: 'Published records created or changed since the first day of the current calendar month (UTC).' },
  verified: { label: 'Records verified against a primary source', of: 'published records', definition: 'Published records whose latest verification decision is "verified against a primary source": an official primary source was retrieved and supports the record. Records verified only by several independent sources are counted separately, under their own label.' },
  unresolved_jurisdictions: { label: 'Jurisdictions with unresolved verification cases', of: 'jurisdictions with published records', definition: 'Jurisdictions with at least one published record whose latest verification decision is: contradicted, outdated, could not be verified, source could not be accessed, or source link broken.' },
};
const BINS: [number, number | null][] = [[1, 2], [3, 5], [6, 10], [11, null]];
/** The map can be coloured by one of these at a time. Classes are categories, never a score or a ranking. */
const MAP_METRICS: Record<string, { label: string; definition: string; classes?: Record<string, string>; bins?: [number, number | null][]; zero?: string }> = {
  strategy: { label: 'National AI strategy', definition: 'Whether a published policy record of type national AI strategy or national AI action plan exists, and whether its recorded status is adopted (adopted, being implemented, completed) or still in preparation.',
    classes: { adopted: 'Adopted strategy or action plan', in_preparation: 'Strategy announced or in preparation', none: 'None in the published records', no_records: 'No published records yet' } },
  law: { label: 'AI-specific law status', definition: 'The furthest stage reached by any published AI-specific law, regulation, decree or executive order of the jurisdiction itself. A proposal is never shown as adopted. EU regulations are recorded under the European Union, not under each member state.',
    classes: { in_force: 'In force or applicable', adopted: 'Adopted, not yet in force', proposed: 'Proposed or drafted', none: 'None in the published records', no_records: 'No published records yet' } },
  records: { label: 'Published records', definition: 'The number of published records for the jurisdiction. It measures how much has been recorded so far, not how much the jurisdiction regulates.', bins: BINS, zero: 'No published records yet' },
  verified: { label: 'Primary-source verification', definition: 'The number of published records whose latest verification decision is "verified against a primary source".', bins: BINS, zero: 'No record verified against a primary source yet' },
  monitoring: { label: 'Monitoring coverage', definition: 'The number of active official sources (government, parliament, regulator, court, official gazette) in the source registry for the jurisdiction. It measures our monitoring, not the jurisdiction.', bins: BINS, zero: 'No official source monitored yet' },
};
const COMPARE_DEFINITIONS: Record<string, string> = {
  ai_law: 'Yes when a published AI-specific law, regulation, decree or executive order is at least adopted. "EU law applies" marks member states bound by EU regulations recorded under the European Union.',
  model: 'A plain description derived from the kinds of published records: a horizontal AI law, AI provisions in existing laws, guidance-led, or policy and strategy only.',
  strategy: 'Yes when a published national AI strategy or action plan is adopted, being implemented or completed.',
  institutions: 'Published institution records for the jurisdiction, with their type.',
  stage: 'Where the jurisdiction\'s own AI-specific legislation stands. Not a ranking and not a judgement of quality.',
  implementation: 'The number of recorded implementation steps and milestones. Where none is recorded the state is "not assessed".',
  enforcement: 'The number of published records that show AI law in application: AI-specific law in force, enforcement actions and court decisions.',
  f_rights: 'Whether a published binding instrument is recorded as containing fundamental-rights protections.', f_transparency: 'Whether a published binding instrument is recorded as containing transparency requirements.',
  f_human_oversight: 'Whether a published binding instrument is recorded as requiring human oversight.', f_risk_based: 'Whether a published binding instrument is recorded as scaling obligations with risk.',
  f_public_sector: 'Whether a published binding instrument is recorded as governing AI in the public sector.', f_sandbox: 'Whether a regulatory sandbox is recorded.', f_penalties: 'Whether a published binding instrument is recorded as providing penalties.',
  commitments: 'Published participation in international AI agreements and frameworks, with the role.', sectors: 'Policy areas named in the published records.',
  verification: 'How many of the jurisdiction\'s published records are verified against a primary source, out of all its published records. This describes our verification work, not the jurisdiction.',
};

/** A recorded in-force date as a full day: "2026" → 2026-01-01, "2026-07" → 2026-07-01 (the first day of the period). */
const IN_FORCE_DAY = `(CASE length(r.in_force_on) WHEN 4 THEN r.in_force_on || '-01-01' WHEN 7 THEN r.in_force_on || '-01' ELSE r.in_force_on END)`;
/** A real calendar day (YYYY-MM-DD), or the first day of a YYYY / YYYY-MM period; anything else is ignored. */
function dayOrPeriodStart(s?: string) {
  if (!s || !/^\d{4}(-\d{2}(-\d{2})?)?$/.test(s)) return undefined;
  const day = s.length === 4 ? `${s}-01-01` : s.length === 7 ? `${s}-01` : s;
  const t = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== day ? undefined : day;
}
/** ORDER BY of the record explorer. Undated records always come last, whatever the direction. */
function recordOrder(q: Record<string, string>, d: string) {
  const dir = q.dir === 'asc' ? 'ASC' : q.dir === 'desc' ? 'DESC' : null;
  const by = (expr: string, def: 'ASC' | 'DESC') => `${expr} ${dir ?? def} NULLS LAST`;
  switch (q.sort) {
    case 'updated': return `r.updated_at ${dir ?? 'DESC'}`;
    case 'title': return `r.title ${dir ?? 'ASC'}`;
    case 'country': return `${by('c.name', 'ASC')}, r.title`;
    case 'verified': return `${by('r.verification_at', 'DESC')}, r.title`;
    case 'in_force': return `${by(`nullif(r.in_force_on, '')`, 'DESC')}, r.title`;
    case 'adopted': return `${by(`nullif(r.adopted_on, '')`, 'DESC')}, r.title`;
    // Most recently in force or adopted first; then by any other recorded date; undated last.
    case 'recent': return `${by(`coalesce(nullif(r.in_force_on, ''), nullif(r.adopted_on, ''))`, 'DESC')}, ${d} DESC NULLS LAST, r.title`;
    default: return `${d} DESC NULLS LAST, r.updated_at DESC`;
  }
}

/** WHERE clause for the record explorer and its CSV export: every filter is optional and they combine with AND. */
/** The completeness rule of Law & Standards (intel/public-fields.ts): records, institutions, developments. */
export async function lawVisibility(db: Db) {
  return { records: await computeVisibility(db, LAW_RECORD_FIELDS), institutions: await computeVisibility(db, LAW_INSTITUTION_FIELDS), developments: await computeVisibility(db, LAW_DEVELOPMENT_FIELDS) };
}
export type LawVisibility = Awaited<ReturnType<typeof lawVisibility>>;
/** `v`: a filter on a field the public does not see is ignored (it would reveal the hidden values through the counts). */
function recordWhere(q: Record<string, string>, v?: Visibility | null) {
  const sees = (f: string) => !v || v.shows(f);
  const params: unknown[] = [];
  const w = [PUB];
  const add = (sql: (n: number) => string, v: unknown) => { params.push(v); w.push(sql(params.length)); };
  const cs = codes(q.country);
  if (cs.length) add((n) => `r.country = ANY($${n}::text[])`, cs);
  if (q.group && /^[a-z_]+$/.test(q.group)) add((n) => `r.country IN (SELECT country FROM intel_group_members WHERE group_code = $${n})`, q.group);
  if (q.region && /^[A-Za-z ]{2,40}$/.test(q.region)) add((n) => `r.country IN (SELECT code FROM countries WHERE region = $${n})`, q.region);
  const kinds = list(q.kind).filter((k) => (KINDS as readonly string[]).includes(k));
  if (kinds.length) add((n) => `r.kind = ANY($${n}::text[])`, kinds);
  if (list(q.subtype).length) add((n) => `r.subtype = ANY($${n}::text[])`, list(q.subtype));
  if (list(q.status).length) add((n) => `r.status = ANY($${n}::text[])`, list(q.status));
  if (q.sector && /^[a-z_]+$/.test(q.sector) && sees('sectors')) add((n) => `$${n} = ANY(r.sectors)`, q.sector);
  if (q.theme && /^[a-z_]+$/.test(q.theme)) add((n) => `$${n} = ANY(r.themes)`, q.theme);
  if (q.lang && /^[a-z]{2,3}$/.test(q.lang) && sees('original_language')) add((n) => `r.original_language = $${n}`, q.lang);
  if (q.grade && /^[A-E]$/.test(q.grade)) add((n) => `r.evidence_grade <= $${n}`, q.grade);
  if (q.ai && ['ai_specific', 'ai_provisions', 'indirect'].includes(q.ai)) add((n) => `r.ai_relation = $${n}`, q.ai);
  if (q.verification && ['human', 'automatic'].includes(q.verification)) add((n) => `r.verification = $${n}`, q.verification);
  // Verification outcome: any of the engine's outcomes, "not_verified" (no decision yet), or the groups "verified" / "unresolved".
  const outs = [...new Set(list(q.outcome).flatMap((o) => (o === 'verified' ? VERIFIED : o === 'unresolved' ? UNRESOLVED : [o])))].filter((o) => o === 'not_verified' || o in VERIFICATION_OUTCOMES);
  if (outs.length) {
    const named = outs.filter((o) => o !== 'not_verified');
    params.push(named);
    w.push(`(r.verification_outcome = ANY($${params.length}::text[])${outs.includes('not_verified') ? ' OR r.verification_outcome IS NULL' : ''})`);
  }
  if (q.implementation && q.implementation in IMPLEMENTATION_STATES) add((n) => `${IMPL} = $${n}`, q.implementation);
  if (q.institution && /^[0-9a-f-]{36}$/.test(q.institution) && sees('institution_id')) add((n) => `(r.institution_id = $${n}::uuid OR EXISTS (SELECT 1 FROM intel_record_institutions x WHERE x.record_id = r.id AND x.institution_id = $${n}::uuid))`, q.institution);
  // Year filters match the recorded date only; a record without that date is never matched by guesswork.
  for (const [param, col] of [['year_published', 'published_on'], ['year_adopted', 'adopted_on'], ['year_in_force', 'in_force_on']] as const) {
    if (q[param] && /^(19|20)\d{2}$/.test(q[param]!) && sees(col)) add((n) => `left(r.${col}, 4) = $${n}`, q[param]);
  }
  // "In force on": the recorded in-force date is on or before the given day AND the recorded status is an in-force
  // status. A partial recorded date (a year, or a year and a month) counts from the first day of that period. A record
  // without an in-force date is never matched: the date is not guessed from the status.
  const asOf = dayOrPeriodStart(q.in_force_on_or_before);
  if (asOf) {
    params.push(asOf);
    w.push(`(r.in_force_on ~ '^[0-9]{4}(-[0-9]{2}(-[0-9]{2})?)?$' AND r.status IN (${inList(APPLIES)}) AND ${IN_FORCE_DAY} <= $${params.length})`);
  }
  const d = `coalesce(r.adopted_on, r.published_on, r.introduced_on, r.announced_on)`;
  // Year range of the full explorer (2 Dec 2026): the year of the record's main date (adopted, else published, introduced,
  // announced). A record without any of these dates is never matched by a year filter.
  const yr = (s?: string) => (s && /^(19|20)\d{2}$/.test(s) ? s : undefined);
  if (yr(q.year_from)) add((n) => `left(${d}, 4) >= $${n}`, q.year_from);
  if (yr(q.year_to)) add((n) => `left(${d}, 4) <= $${n}`, q.year_to);
  if (isDate(q.since)) add((n) => `${d} >= $${n}`, q.since);
  if (isDate(q.until)) add((n) => `${d} <= $${n}`, q.until);
  if (q.q && q.q.trim().length >= 2) {
    const ts = q.q.replace(/[^\p{L}\p{N}\s-]/gu, ' ').trim().split(/\s+/).filter((x) => x.length > 1).slice(0, 10).map((x) => `${x}:*`).join(' & ');
    if (ts) add((n) => `r.search @@ to_tsquery('simple', $${n})`, ts);
  }
  return { where: w.join(' AND '), params, dateExpr: d };
}

export function intelRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  const cache = (c: any, s = 300) => c.header('Cache-Control', `public, max-age=${s}`);
  const countryBySlug = async (slug: string) => (await db.query<any>(`SELECT code, name, slug, region, subregion, kind, priority, research_note FROM countries WHERE slug = $1 OR code = upper($1)`, [slug])).rows[0];
  // The completeness rule, read once per request (every route below shapes its answers with it).
  let V: LawVisibility;
  app.use('*', async (_c, next) => { V = await lawVisibility(db); await next(); });
  const inst = (i: Record<string, any>) => omitHidden(V.institutions, i);
  const dev = (d: Record<string, any>) => omitHidden(V.developments, d);
  // `subnational` is read from the scope field, so it is withheld wherever the scope field is hidden.
  const shape = (r: any): any => omitHidden(V.records, { ...r, ...publicBinding(r), last_verified_at: iso(r.last_verified_at), updated_at: iso(r.updated_at), verification_outcome: r.verification_outcome ?? null, verification_at: iso(r.verification_at), verification_label: outcomeLabel(r.verification_outcome), status_label: r.status ? (statusesFor(r.kind as Kind) as Record<string, string>)[r.status] ?? r.status : null, type_label: (SUBTYPES as any)[r.kind]?.[r.subtype] ?? r.subtype, ...(V.records.shows('scope') ? {} : { subnational: undefined }) } as Record<string, any>);

  /** A source check as readers may see it: where, what kind of source, when, how, the result and the quoted passages
   *  that were found in the retrieved text. Reviewer notes, storage paths, engine details and proposal links stay internal. */
  const publicCheck = (k: any, maxQuotes = 6) => ({
    record_id: k.record_id ?? undefined, record_title: k.record_title ?? undefined, url: k.url, final_url: k.final_url && k.final_url !== k.url ? k.final_url : null,
    source_role: k.source_role, source_tier: k.source_tier ?? null, tier_label: k.source_tier ? SOURCE_TIERS[k.source_tier]?.label ?? null : null,
    checked_at: iso(k.checked_at), method: k.method, outcome: k.outcome, outcome_label: CHECK_OUTCOMES[k.outcome] ?? k.outcome,
    quotes: (Array.isArray(k.claims) ? k.claims : []).filter((x: any) => x && x.verdict === 'supported' && x.found !== false && typeof x.quote === 'string' && x.quote.trim())
      .slice(0, maxQuotes).map((x: any) => ({ field: String(x.field ?? ''), quote: String(x.quote).slice(0, 600) })),
  });

  app.get('/meta', async (c) => { cache(c, 3600); return c.json({
    ...(await datasetTerms(db, 'law-and-standards')),
    kinds: KINDS, subtypes: SUBTYPES, statusDefinitions: Object.fromEntries(Object.entries(LEGAL_STATUSES).map(([k, v]) => [k, v.definition])), statuses: { legal: Object.fromEntries(Object.entries(LEGAL_STATUSES).map(([k, v]) => [k, v.label])), policy: POLICY_STATUSES, research: POLICY_STATUSES, consultation: CONSULTATION_STATUSES, enforcement: CASE_STATUSES, court: CASE_STATUSES, agreement: AGREEMENT_STATUSES, discussion: {} },
    ...(V.records.shows('sectors') || V.developments.shows('sectors') ? { sectors: SECTORS.map(([code, name]) => ({ code, name })) } : {}), themes: THEMES.map(([code, name, description]) => ({ code, name, description })),
    groups: GROUPS.map((g) => ({ code: g.code, name: g.name, kind: g.kind })), compareRegions: COMPARE_REGIONS, developmentCategories: DEVELOPMENT_CATEGORIES, institutionTypes: INSTITUTION_TYPES,
    findings: FINDINGS, dimensions: DIMENSIONS, grades: GRADES, stages: STAGES, verificationOutcomes: VERIFICATION_OUTCOMES, notVerified: NOT_VERIFIED, implementationStates: IMPLEMENTATION_STATES, sourceTiers: SOURCE_TIERS, checkOutcomes: CHECK_OUTCOMES,
    regions: (await db.query<{ region: string }>(`SELECT DISTINCT region FROM countries WHERE region IS NOT NULL AND region <> '' ORDER BY region`)).rows.map((x) => x.region), languages: Object.fromEntries(Object.entries(LANGUAGES).map(([k, v]) => [k, v.name])),
  }); });

  app.get('/methodology', async (c) => { cache(c, 3600); return c.json({ ...METHODOLOGY, ...(await datasetTerms(db, 'law-and-standards')), legalStatuses: LEGAL_STATUSES, policyStatuses: POLICY_STATUSES, verificationOutcomes: VERIFICATION_OUTCOMES, notVerified: NOT_VERIFIED, implementationStates: IMPLEMENTATION_STATES, sourceTiers: SOURCE_TIERS, checkOutcomes: CHECK_OUTCOMES, statistics: STAT_DEFS, mapMetrics: MAP_METRICS, grades: GRADES, findings: FINDINGS, groups: GROUPS.map((g) => ({ code: g.code, name: g.name, kind: g.kind, definition: g.definition, members: g.members.length, sourceUrl: g.sourceUrl ?? null })) }); });

  app.get('/overview', async (c) => {
    const o = await overview(db);
    const devs = (await db.query<any>(`SELECT d.id, d.headline, d.country, c.name AS country_name, c.slug, d.category, d.event_on, d.published_on, d.summary, d.significance, d.status_after, d.record_id, d.source_url, d.institution_name, d.grade, d.confidence
      FROM intel_public_developments d LEFT JOIN countries c ON c.code = d.country ORDER BY coalesce(d.event_on, d.published_on) DESC NULLS LAST, d.created_at DESC LIMIT 12`)).rows;
    const upcoming = await calendar(db, { to: new Date(Date.now() + 365 * 864e5).toISOString().slice(0, 10) });
    cache(c, 120);
    return c.json({ ...o, latest: devs, upcoming: upcoming.slice(0, 10) });
  });

  // Highlights: rule-based observations from the database, each linked to the records that support it.
  app.get('/highlights', async (c) => {
    const out: { text: string; kind: string; records: { id: string; title: string; country: string | null }[] }[] = [];
    // Each sentence counts what it names, on the date of the event: legislation is a legal instrument of a law type
    // (not guidance or a standard), a strategy is a national AI strategy or action plan. A development recorded in the
    // window whose event is older, or has no recorded date, is not counted.
    const recent = (await db.query<any>(`SELECT d.category, d.record_id, d.country, r.title, r.kind, r.subtype FROM intel_public_developments d JOIN intel_records r ON r.id = d.record_id
      WHERE d.significance >= 2 AND ${eventWithin(60)} ORDER BY d.significance DESC, d.event_on DESC`)).rows;
    const records = (rows: any[]) => [...new Map(rows.map((d) => [d.record_id, { id: d.record_id, title: d.title, country: d.country }])).values()];
    const law = recent.filter((d) => ['new_legislation', 'legislative_proposal', 'status_change'].includes(d.category) && d.kind === 'legal' && !['guidance', 'code_of_practice', 'standard'].includes(d.subtype));
    const lawCountries = new Set(law.map((d) => d.country).filter(Boolean)).size;
    if (lawCountries) out.push({ kind: 'legislation', text: `${lawCountries} countr${lawCountries === 1 ? 'y' : 'ies'} with new or advancing AI legislation in the last 60 days.`, records: records(law).slice(0, 6) });
    const strat = records(recent.filter((d) => d.category === 'strategy' && d.kind === 'policy' && ['national_ai_strategy', 'action_plan'].includes(d.subtype)));
    if (strat.length) out.push({ kind: 'strategy', text: `${strat.length} national AI strateg${strat.length === 1 ? 'y' : 'ies'} or action plans recorded in the last 60 days.`, records: strat.slice(0, 6) });
    const soon = (await calendar(db, { to: new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10) })).filter((m) => m.record_id);
    if (soon.length) out.push({ kind: 'deadline', text: `${soon.length} regulatory milestone${soon.length === 1 ? '' : 's'} due in the next 90 days.`, records: soon.slice(0, 6).map((m) => ({ id: m.record_id, title: `${m.due_on}: ${m.title}`, country: m.country })) });
    const overdue = (await db.query<any>(`SELECT m.record_id, m.title, m.due_on, m.country FROM intel_milestones m WHERE m.state = 'published' AND m.status = 'scheduled' AND m.due_on < to_char(now(), 'YYYY-MM-DD') AND m.record_id IS NOT NULL ORDER BY m.due_on DESC LIMIT 6`)).rows;
    if (overdue.length) out.push({ kind: 'delay', text: `${overdue.length} milestone${overdue.length === 1 ? ' has' : 's have'} passed without a confirmed outcome — possible implementation delays to check.`, records: overdue.map((m) => ({ id: m.record_id, title: `${m.due_on}: ${m.title}`, country: m.country })) });
    cache(c, 300);
    return c.json({ items: out, note: 'Generated automatically from published records by fixed rules; each links to the records behind it.' });
  });

  // Live statistics for the landing page and the app: every figure is one SQL count over published records, with its
  // denominator and its definition. Nothing is stored, estimated or rounded.
  const latestRun = async () => {
    const r = (await db.query<any>(`SELECT period, status, started_at, finished_at FROM intel_verification_runs WHERE kind = 'monthly' AND status IN ('completed','partial') ORDER BY coalesce(finished_at, started_at) DESC NULLS LAST LIMIT 1`)).rows[0];
    return r ? { period: r.period, status: r.status, started_at: iso(r.started_at), finished_at: iso(r.finished_at) } : null;
  };
  // The latest public dataset workbook of a finished monthly run (the same row /v1/intel/dataset reports): its version
  // label and month. Internal files are ignored.
  const latestDataset = async () => {
    const a = (await db.query<any>(`SELECT a.dataset_version, a.period, a.records, a.created_at FROM intel_archives a JOIN intel_verification_runs n ON n.id = a.run_id
      WHERE a.kind = 'workbook' AND NOT a.internal AND a.dataset_version IS NOT NULL AND n.kind = 'monthly' AND n.status IN ('completed','partial') ORDER BY n.period DESC, a.created_at DESC LIMIT 1`)).rows[0];
    return a ? { version: String(a.dataset_version), period: a.period ?? null, records: a.records ?? null, created_at: iso(a.created_at) } : null;
  };
  app.get('/stats', async (c) => {
    const t = (await db.query<any>(`SELECT
        (SELECT count(*)::int FROM countries) AS jurisdictions_all,
        count(DISTINCT r.country)::int AS jurisdictions,
        count(*)::int AS records,
        count(*) FILTER (WHERE r.kind = 'legal')::int AS legal,
        count(*) FILTER (WHERE r.kind = 'policy' AND r.subtype IN ('national_ai_strategy','action_plan'))::int AS strategies,
        count(*) FILTER (WHERE ${LAW_IN_FORCE})::int AS laws_in_force,
        count(*) FILTER (WHERE ${DRAFT})::int AS drafts,
        count(*) FILTER (WHERE r.updated_at >= date_trunc('month', now()))::int AS updated_this_month,
        count(*) FILTER (WHERE r.verification_outcome IN (${inList(PRIMARY)}))::int AS verified,
        count(DISTINCT r.country) FILTER (WHERE r.verification_outcome IN (${inList(UNRESOLVED)}))::int AS unresolved_jurisdictions,
        max(r.verification_at) AS last_record_verification, max(r.updated_at) AS last_record_update,
        (SELECT count(*)::int FROM intel_institutions WHERE state = 'published' AND deleted_at IS NULL) AS institutions
      FROM intel_records r WHERE ${PUB}`)).rows[0];
    const by = new Map((await db.query<{ o: string | null; n: number }>(`SELECT r.verification_outcome AS o, count(*)::int AS n FROM intel_records r WHERE ${PUB} GROUP BY 1`)).rows.map((x) => [x.o ?? 'not_verified', x.n]));
    const ind = (k: string, value: number, of: number | null) => ({ value, of, label: STAT_DEFS[k]!.label, of_label: STAT_DEFS[k]!.of, definition: STAT_DEFS[k]!.definition });
    cache(c, 120);
    return c.json({
      // generated_at is the time of this answer; data_as_of is the date of the DATA (the latest public monthly workbook, else
      // the latest change to a published record): the dashboard's "Data as of" and its citation read data_as_of.
      generated_at: new Date().toISOString(), data_as_of: (await intelFacts()).data_as_of, empty: t.records === 0, records: t.records,
      indicators: {
        jurisdictions: ind('jurisdictions', t.jurisdictions, t.jurisdictions_all), strategies: ind('strategies', t.strategies, t.records), laws_in_force: ind('laws_in_force', t.laws_in_force, t.legal),
        drafts: ind('drafts', t.drafts, t.legal), institutions: ind('institutions', t.institutions, null), updated_this_month: ind('updated_this_month', t.updated_this_month, t.records),
        verified: ind('verified', t.verified, t.records), unresolved_jurisdictions: ind('unresolved_jurisdictions', t.unresolved_jurisdictions, t.jurisdictions),
      },
      verification: { total: t.records, verified: t.verified,
        by_outcome: [...Object.entries(VERIFICATION_OUTCOMES).map(([code, v]) => ({ code, label: v.label, group: v.group, definition: v.definition, n: by.get(code) ?? 0 })),
          { code: NOT_VERIFIED.code, label: NOT_VERIFIED.label, group: 'not_verified', definition: NOT_VERIFIED.definition, n: by.get('not_verified') ?? 0 }] },
      // Two different dates: when the monitoring cycle last ran, and when a record was last individually verified.
      monitoring: { last_run: await latestRun(), dataset: await latestDataset(), last_record_verification: iso(t.last_record_verification), last_record_update: iso(t.last_record_update) },
    });
  });

  // The dashboard's trend figures: counts by year, legal stage, region, instrument type and policy theme, the most
  // documented jurisdictions and the monthly update schedule. Published records only; counts, never scores.
  app.get('/dashboard', async (c) => {
    // The year of the earliest milestone date, among the dates the public sees on the records (a date column the
    // completeness rule hides is not counted on: the chart can be recounted from the published records).
    const dates = ['adopted_on', 'in_force_on', 'published_on', 'introduced_on', 'announced_on'].filter((d) => V.records.shows(d));
    const YEAR = dates.length ? earliestYear(dates.map((d) => `r.${d}`)) : 'NULL::text';
    // A legal record without a recorded status is neither a law nor a draft.
    const GROUP = `CASE WHEN ${DRAFT} THEN 'draft' WHEN r.kind = 'legal' AND r.status IS NOT NULL THEN 'law' WHEN ${POLICY} THEN 'policy' ELSE 'other' END`;
    const q = async <T,>(sql: string) => (await db.query<T>(sql)).rows;
    const years = await q<{ y: string | null; g: string; n: number }>(`SELECT ${YEAR} AS y, ${GROUP} AS g, count(*)::int AS n FROM intel_records r WHERE ${PUB} GROUP BY 1, 2`);
    const statuses = await q<{ status: string; n: number }>(`SELECT r.status, count(*)::int AS n FROM intel_records r WHERE ${PUB} AND r.kind = 'legal' GROUP BY 1`);
    const regions = await q<any>(`SELECT c.region, count(DISTINCT c.code)::int AS jurisdictions, count(DISTINCT r.country)::int AS covered, count(r.id)::int AS records,
        count(r.id) FILTER (WHERE ${LAW_IN_FORCE})::int AS laws_in_force, count(r.id) FILTER (WHERE ${DRAFT})::int AS drafts,
        count(r.id) FILTER (WHERE ${POLICY})::int AS policies
      FROM countries c LEFT JOIN intel_records r ON r.country = c.code AND ${PUB} WHERE c.region IS NOT NULL GROUP BY 1 ORDER BY records DESC`);
    const types = await q<{ kind: Kind; subtype: string; n: number }>(`SELECT r.kind, r.subtype, count(*)::int AS n FROM intel_records r WHERE ${PUB} GROUP BY 1, 2 ORDER BY n DESC LIMIT 8`);
    const themes = await q<{ code: string; n: number; countries: number }>(`SELECT t AS code, count(*)::int AS n, count(DISTINCT r.country)::int AS countries FROM intel_records r, unnest(r.themes) t WHERE ${PUB} GROUP BY 1 ORDER BY n DESC LIMIT 10`);
    const top = await q<any>(`SELECT r.country AS code, c.name, c.slug, c.region, count(*)::int AS records, count(*) FILTER (WHERE ${LAW_IN_FORCE})::int AS laws_in_force,
        count(*) FILTER (WHERE ${DRAFT})::int AS drafts, count(*) FILTER (WHERE ${POLICY})::int AS policies,
        count(*) FILTER (WHERE r.verification_outcome IN (${inList(PRIMARY)}))::int AS verified
      FROM intel_records r JOIN countries c ON c.code = r.country WHERE ${PUB} GROUP BY 1, 2, 3, 4 ORDER BY records DESC, c.name LIMIT 12`);
    // Binding as the record pages state it: a draft or a withdrawn proposal is not counted as binding.
    const binding = { binding: 0, non_binding: 0, not_recorded: 0, total: 0 };
    for (const r of await q<any>(`SELECT r.kind, r.status, r.binding FROM intel_records r WHERE ${PUB}`)) { const b = publicBinding(r).binding; binding[b === true ? 'binding' : b === false ? 'non_binding' : 'not_recorded'] += 1; binding.total += 1; }
    const yr = new Map<string, Record<string, number>>(); let undated = 0;
    for (const r of years) { if (!r.y || !/^\d{4}$/.test(r.y)) { undated += r.n; continue; } const o = yr.get(r.y) ?? { law: 0, draft: 0, policy: 0, other: 0 }; o[r.g] = (o[r.g] ?? 0) + r.n; yr.set(r.y, o); }
    const first = Math.max(2017, Math.min(...[...yr.keys()].map(Number), new Date().getUTCFullYear()));
    const before = [...yr].filter(([y]) => Number(y) < first).reduce((n, [, o]) => n + o.law! + o.draft! + o.policy! + o.other!, 0);
    const stage = { pre: 0, adopted: 0, applies: 0, ended: 0, not_recorded: 0 } as Record<string, number>;
    for (const s of statuses) stage[legalStage(s.status)]! += s.n;
    const settings = await monthlySettings(db);
    const next = nextScheduled(new Date(), settings);
    cache(c, 300);
    return c.json({
      generated_at: new Date().toISOString(), data_as_of: (await intelFacts()).data_as_of,
      by_year: { from: first, before, undated, items: Array.from({ length: new Date().getUTCFullYear() - first + 1 }, (_, i) => String(first + i)).map((y) => ({ year: y, ...(yr.get(y) ?? { law: 0, draft: 0, policy: 0, other: 0 }) })),
        series: { law: 'Laws and regulations', draft: 'Drafts and bills', policy: 'Strategies and policies', other: 'Other instruments' },
        definition: 'Each published record is counted once, in the year of its earliest recorded milestone date (adoption, entry into force, publication, introduction or announcement). Records without a recorded date are left out and counted separately.' },
      legal_pipeline: { total: statuses.reduce((n, s) => n + s.n, 0), not_recorded: stage.not_recorded, stages: [
        { code: 'pre', label: 'Proposed or in drafting', n: stage.pre, definition: 'Announced, under consultation, drafted, introduced or under legislative review. Not law.' },
        { code: 'adopted', label: 'Adopted, not yet in force', n: stage.adopted, definition: 'Finally approved or published, with entry into force still to come or not recorded.' },
        { code: 'applies', label: 'In force', n: stage.applies, definition: 'In force, partially or fully applicable, or in force as amended.' },
        { code: 'ended', label: 'Ended', n: stage.ended, definition: 'Repealed, withdrawn, superseded, rejected, lapsed or expired.' }] },
      by_region: regions,
      by_type: types.map((t) => ({ ...t, label: SUBTYPES[t.kind]?.[t.subtype] ?? t.subtype })),
      by_theme: themes.map((t) => ({ ...t, label: THEMES.find((x) => x[0] === t.code)?.[1] ?? t.code })),
      top_jurisdictions: top.map((t) => ({ ...t, flag: flagOf(t.code) })),
      binding,
      schedule: { enabled: settings.enabled, day: settings.day, hour: settings.hour, next_run_at: next ? next.toISOString() : null, last_run: await latestRun() },
    });
  });

  // Per-jurisdiction values for the selectable colouring of the world map. Categories and counts only: no composite score.
  app.get('/map-metrics', async (c) => {
    const LAWLIKE = `r.kind = 'legal' AND r.ai_relation = 'ai_specific' AND r.subtype IN ('law','regulation','decree','executive_order')`;
    const rows = (await db.query<any>(`SELECT c.code, c.name, c.slug, c.region, c.kind,
        count(r.id)::int AS records,
        count(r.id) FILTER (WHERE r.kind = 'policy' AND r.subtype IN ('national_ai_strategy','action_plan') AND r.status IN ('adopted','being_implemented','completed'))::int AS strategy_adopted,
        count(r.id) FILTER (WHERE r.kind = 'policy' AND r.subtype IN ('national_ai_strategy','action_plan') AND r.status IN ('announced','in_preparation','under_consultation'))::int AS strategy_prep,
        count(r.id) FILTER (WHERE ${LAWLIKE} AND r.status IN (${inList(APPLIES)}))::int AS law_in_force,
        count(r.id) FILTER (WHERE ${LAWLIKE} AND r.status IN (${inList(ADOPTED_ONLY)}))::int AS law_adopted,
        count(r.id) FILTER (WHERE r.kind = 'legal' AND r.ai_relation = 'ai_specific' AND r.status IN (${inList(PRE)}))::int AS law_proposed,
        count(r.id) FILTER (WHERE r.verification_outcome IN (${inList(PRIMARY)}))::int AS verified
      FROM countries c LEFT JOIN intel_records r ON r.country = c.code AND ${PUB} GROUP BY c.code, c.name, c.slug, c.region, c.kind ORDER BY c.name`)).rows;
    const src = new Map((await db.query<{ country: string; n: number }>(`SELECT x.country, count(DISTINCT x.id)::int AS n FROM (
        SELECT s.id, s.country FROM news_sources s WHERE s.hub AND s.active AND s.deleted_at IS NULL AND s.country IS NOT NULL AND coalesce(s.grade, CASE WHEN s.category IN ('government','regulator','parliament','court','gazette') THEN 'A' END) = 'A'
        UNION SELECT s.id, sc.country FROM news_sources s JOIN intel_source_countries sc ON sc.source_id = s.id WHERE s.hub AND s.active AND s.deleted_at IS NULL AND coalesce(s.grade, CASE WHEN s.category IN ('government','regulator','parliament','court','gazette') THEN 'A' END) = 'A') x GROUP BY x.country`)).rows.map((x) => [x.country, x.n]));
    const eu = new Set((await db.query<{ country: string }>(`SELECT country FROM intel_group_members WHERE group_code = 'eu'`)).rows.map((x) => x.country));
    cache(c);
    return c.json({ metrics: MAP_METRICS, note: 'Each metric is a category or a count taken from published records. No composite score is calculated and jurisdictions are not ranked.',
      items: rows.map((r) => ({ code: r.code, name: r.name, slug: r.slug, region: r.region, kind: r.kind, flag: flagOf(r.code), eu_member: eu.has(r.code), records: r.records,
        strategy: !r.records ? 'no_records' : r.strategy_adopted ? 'adopted' : r.strategy_prep ? 'in_preparation' : 'none',
        law: !r.records ? 'no_records' : r.law_in_force ? 'in_force' : r.law_adopted ? 'adopted' : r.law_proposed ? 'proposed' : 'none',
        verified: r.verified, monitoring: src.get(r.code) ?? 0 })) });
  });

  // ---- country index and profile: one classification of a jurisdiction's published records (intel/classify.ts), used
  // for both so that the counts in the index always equal the tables on the profile. A draft or bill is only ever in
  // "pipeline"; a legal record without a recorded status is in none of them ("not_recorded").
  /** Active official sources (source grade A) in the Hub's source registry, per jurisdiction: what is monitored, not what exists. */
  const officialSources = async () => new Map((await db.query<{ country: string; n: number }>(`SELECT x.country, count(DISTINCT x.id)::int AS n FROM (
      SELECT s.id, s.country FROM news_sources s WHERE s.hub AND s.active AND s.deleted_at IS NULL AND s.country IS NOT NULL AND coalesce(s.grade, CASE WHEN s.category IN ('government','regulator','parliament','court','gazette') THEN 'A' END) = 'A'
      UNION SELECT s.id, sc.country FROM news_sources s JOIN intel_source_countries sc ON sc.source_id = s.id WHERE s.hub AND s.active AND s.deleted_at IS NULL AND coalesce(s.grade, CASE WHEN s.category IN ('government','regulator','parliament','court','gazette') THEN 'A' END) = 'A') x GROUP BY x.country`)).rows.map((x) => [x.country, x.n]));

  app.get('/countries', async (c) => {
    const feats = await countryFeatures(db);
    const groups = new Map<string, Record<string, number>>();
    for (const r of (await db.query<any>(`SELECT r.country, r.kind, r.subtype, r.status, r.binding FROM intel_records r WHERE ${PUB} AND r.country IS NOT NULL`)).rows) {
      const g = groups.get(r.country) ?? {}; const k = recordClass(r); g[k] = (g[k] ?? 0) + 1; if (r.kind === 'policy') g.policy = (g.policy ?? 0) + 1; groups.set(r.country, g);
    }
    const src = await officialSources();
    cache(c);
    return c.json({
      summary: { jurisdictions: feats.length, with_records: feats.filter((f) => f.records > 0).length },
      definitions: {
        laws_in_force: 'Published binding laws, regulations, decrees and orders whose recorded legal status is in force, partially applicable, fully applicable or amended.',
        adopted_not_in_force: 'Published binding instruments recorded as adopted or published but not yet in force.',
        drafts: 'Published records of drafts, bills and proposals that have not been adopted. A draft is not law.',
        policies: 'Published policy records: national AI strategies, action plans and other policy documents, at any recorded status.',
        guidance: 'Published strategies, action plans, policies, guidance, standards and other non-binding instruments.',
        official_sources: 'Active official sources for the jurisdiction in the source registry. It describes our monitoring, not the jurisdiction.',
      },
      items: feats.map((f) => { const g = groups.get(f.code) ?? {}; return { ...f, flag: flagOf(f.code), laws_in_force: g.in_force ?? 0, adopted_not_in_force: g.adopted ?? 0, drafts: g.pipeline ?? 0, policies: g.policy ?? 0, guidance: g.guidance ?? 0, official_sources: src.get(f.code) ?? 0 }; }),
    });
  });

  app.get('/countries/:slug', async (c) => {
    const country = await countryBySlug(c.req.param('slug'));
    if (!country) return c.json({ error: 'not_found' }, 404);
    const code = country.code;
    const allFeats = await countryFeatures(db);
    const feats = allFeats.find((f) => f.code === code)!;
    const recs = (await db.query<any>(`SELECT ${LIST_COLS}, r.position_type, r.speaker, r.objectives, r.budget FROM intel_records r LEFT JOIN countries c ON c.code = r.country LEFT JOIN intel_institutions i ON i.id = r.institution_id
      WHERE ${PUB} AND r.country = $1 ORDER BY coalesce(r.in_force_on, r.adopted_on, r.published_on, r.introduced_on, r.announced_on) DESC NULLS LAST`, [code])).rows.map(shape);
    const euRecs = feats.groups.includes('eu') ? (await db.query<any>(`SELECT ${LIST_COLS} FROM intel_records r LEFT JOIN countries c ON c.code = r.country LEFT JOIN intel_institutions i ON i.id = r.institution_id
      WHERE ${PUB} AND r.country = 'EU' AND r.kind = 'legal' AND r.binding IS NOT FALSE ORDER BY r.adopted_on DESC NULLS LAST LIMIT 20`)).rows.map(shape) : [];
    // EU members: the member state's own measures linked to EU law (national implementing acts, designated authorities,
    // sandboxes, debates) — national records, shown next to (never merged into) the EU law that applies directly.
    const euNational = feats.groups.includes('eu') ? (await db.query<any>(`SELECT DISTINCT ${LIST_COLS}, x.type AS relation, e.title AS eu_title, e.id AS eu_id FROM intel_records r
      JOIN intel_relationships x ON x.from_id = r.id AND x.state = 'published' JOIN intel_records e ON e.id = x.to_id AND e.country = 'EU' AND e.state = 'published'
      LEFT JOIN countries c ON c.code = r.country LEFT JOIN intel_institutions i ON i.id = r.institution_id
      WHERE ${PUB} AND r.country = $1 ORDER BY r.title`, [code])).rows.map(shape) : [];
    const institutions = (await db.query<any>(`SELECT i.id, i.name, i.original_name, i.type, i.mandate, i.supervisory_powers, i.enforcement_powers, i.website, i.established_on, i.status, i.last_verified_at, i.verification_outcome, i.verification_at,
        (SELECT array_agg(DISTINCT x.role) FROM intel_record_institutions x JOIN intel_records r ON r.id = x.record_id WHERE x.institution_id = i.id AND ${PUB}) AS roles
      FROM intel_institutions i WHERE i.country = $1 AND i.state = 'published' AND i.deleted_at IS NULL ORDER BY i.name`, [code])).rows
      .map((i) => inst({ ...i, roles: i.roles ?? [], last_verified_at: iso(i.last_verified_at), verification_at: iso(i.verification_at), verification_label: outcomeLabel(i.verification_outcome) }));
    const commitments = (await db.query<any>(`SELECT framework, role, signed_on, ratified_on, status, note, source_url, agreement_id FROM intel_commitments WHERE country = $1 AND state = 'published' ORDER BY framework`, [code])).rows;
    const developments = (await db.query<any>(`SELECT id, headline, category, event_on, published_on, summary, significance, status_after, record_id, source_url, sectors FROM intel_public_developments WHERE country = $1 ORDER BY coalesce(event_on, published_on) DESC NULLS LAST LIMIT ${PAGE}`, [code])).rows.map(dev);
    const developmentsTotal = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_public_developments WHERE country = $1`, [code])).rows[0]!.n;
    const briefing = (await db.query<any>(`SELECT id, title, content, data_cutoff, published_at, ai_model FROM intel_briefings WHERE scope = 'country' AND country = $1 AND status = 'published' ORDER BY published_at DESC LIMIT 1`, [code])).rows[0] ?? null;
    const cov = (await coverage(db)).find((x) => x.code === code);
    const findings = (await db.query<any>(`SELECT dimension, finding, note, source_url, decided_at FROM intel_findings WHERE country = $1`, [code])).rows;
    // Cross-link to the newsroom: the latest published AIPolicy News articles about this country (published only).
    const news = (await db.query<any>(`SELECT slug, headline, category, published_at FROM news_stories WHERE status = 'published' AND slug IS NOT NULL AND jurisdictions @> ARRAY[$1]::text[] ORDER BY published_at DESC LIMIT 5`, [code])).rows;
    const groups = (await db.query<any>(`SELECT g.code, g.name, g.kind FROM intel_group_members m JOIN intel_groups g ON g.code = m.group_code WHERE m.country = $1 ORDER BY g.kind, g.name`, [code])).rows;
    const by = (fn: (r: any) => boolean) => recs.filter(fn);
    // Verification coverage of this jurisdiction's published records, and the sources the checks rest on. Only checks
    // attached to published records are read: nothing about proposals in the review queue is exposed.
    const outcomes = new Map<string, number>();
    for (const r of recs) outcomes.set(r.verification_outcome ?? 'not_verified', (outcomes.get(r.verification_outcome ?? 'not_verified') ?? 0) + 1);
    const checks = (await db.query<any>(`SELECT DISTINCT ON (k.record_id, k.url) k.record_id, r.title AS record_title, k.url, k.final_url, k.source_role, k.source_tier, k.checked_at, k.method, k.outcome, k.claims
      FROM intel_source_checks k JOIN intel_records r ON r.id = k.record_id WHERE ${PUB} AND r.country = $1 ORDER BY k.record_id, k.url, k.checked_at DESC`, [code])).rows
      .sort((a, b) => (a.source_tier ?? 9) - (b.source_tier ?? 9) || String(b.checked_at).localeCompare(String(a.checked_at))).slice(0, 40).map(publicCheck);
    const listed = (await db.query<any>(`SELECT e.url, max(e.publisher) AS publisher, min(e.grade) AS grade, max(e.retrieved_at) AS retrieved_at, count(DISTINCT e.record_id)::int AS records
      FROM intel_evidence e JOIN intel_records r ON r.id = e.record_id WHERE ${PUB} AND r.country = $1 AND e.url IS NOT NULL GROUP BY e.url ORDER BY min(e.grade) NULLS LAST, count(DISTINCT e.record_id) DESC, e.url LIMIT 40`, [code])).rows.map((e) => ({ ...e, retrieved_at: iso(e.retrieved_at) }));
    const listedTotal = (await db.query<{ n: number }>(`SELECT count(DISTINCT e.url)::int AS n FROM intel_evidence e JOIN intel_records r ON r.id = e.record_id WHERE ${PUB} AND r.country = $1`, [code])).rows[0]!.n;
    const cap = (list: any[]) => list.slice(0, SECTION_CAP);
    const legal = by((r) => r.kind === 'legal'), policy = by((r) => r.kind === 'policy'), research = by((r) => r.kind === 'research'), discussion = by((r) => r.kind === 'discussion'),
      consultation = by((r) => r.kind === 'consultation'), enforcement = by((r) => r.kind === 'enforcement' || r.kind === 'court');
    const strategies = policy.filter((r) => ['national_ai_strategy', 'action_plan'].includes(r.subtype));
    // The first screen of the profile: what applies today, what is pending, the strategy, the lead bodies. Every record
    // of the jurisdiction is listed (no cap) in a lean shape; the page paginates. Same classification as /countries.
    const today = new Date().toISOString().slice(0, 10);
    const lean = (r: any) => omitHidden(V.records, { id: r.id, kind: r.kind, subtype: r.subtype, type_label: r.type_label, title: r.title, original_title: r.original_title, original_language: r.original_language, status: r.status, status_label: r.status_label, binding: r.binding,
      announced_on: r.announced_on, introduced_on: r.introduced_on, adopted_on: r.adopted_on, published_on: r.published_on, in_force_on: r.in_force_on, applicable_on: r.applicable_on,
      // the latest recorded step that has already happened (a planned future date is not a step taken)
      last_date: [r.announced_on, r.introduced_on, r.adopted_on, r.published_on, r.in_force_on].filter((x) => x && String(x) <= today).sort().pop() ?? null,
      verification_outcome: r.verification_outcome, verification_label: r.verification_label, verification_at: r.verification_at } as Record<string, any>) as any;
    const desc = (k: (r: any) => string | null) => (a: any, b: any) => String(k(b) ?? '').localeCompare(String(k(a) ?? '')) || String(a.title).localeCompare(String(b.title));
    const grouped = (g: string) => recs.filter((r) => recordClass(r) === g).map(lean);
    const pInForce = grouped('in_force').sort(desc((r) => r.in_force_on ?? r.adopted_on)), pAdopted = grouped('adopted').sort(desc((r) => r.adopted_on ?? r.published_on)),
      pPipeline = grouped('pipeline').sort(desc((r) => r.last_date)), pGuidance = grouped('guidance').sort(desc((r) => r.last_date)), pEnded = grouped('ended').sort(desc((r) => r.last_date)), pNotRecorded = grouped('not_recorded');
    const euInForce = euRecs.filter((r) => recordClass(r) === 'in_force').map(lean).sort(desc((r) => r.in_force_on ?? r.adopted_on));
    const liveStrategy = (r: any) => !['expired', 'superseded', 'withdrawn'].includes(r.status);
    const strategyPick = [...strategies].sort((a, b) => Number(liveStrategy(b)) - Number(liveStrategy(a)) || Number(b.subtype === 'national_ai_strategy') - Number(a.subtype === 'national_ai_strategy')
      || String(b.adopted_on ?? b.published_on ?? b.announced_on ?? '').localeCompare(String(a.adopted_on ?? a.published_on ?? a.announced_on ?? '')))[0] ?? null;
    const LEAD_TYPES = ['national_ai_office', 'ai_regulator'], LEAD_ROLES = ['responsible', 'supervisor', 'enforcer'];
    const designated = institutions.filter((i) => LEAD_TYPES.includes(i.type) || i.roles.some((x: string) => LEAD_ROLES.includes(x)));
    const leadItem = (i: any) => ({ id: i.id, name: i.name, type: i.type, type_label: INSTITUTION_TYPES[i.type] ?? i.type });
    const srcCount = (await officialSources()).get(code) ?? 0;
    const neighbours = recs.length ? [] : allFeats.filter((f) => f.code !== code && f.subregion === country.subregion && f.records > 0).map((f) => ({ code: f.code, name: f.name, slug: f.slug, flag: flagOf(f.code), records: f.records })).slice(0, 12);
    cache(c);
    return c.json({
      profile: {
        summary: { in_force: pInForce.length, adopted_not_in_force: pAdopted.length, pipeline: pPipeline.length, guidance: pGuidance.length, ended: pEnded.length, not_recorded: pNotRecorded.length, eu_in_force: euInForce.length,
          // of the EU instruments in force, those that apply directly in the member state: regulations (a directive does not)
          eu_regulations: euInForce.filter(isEuRegulation).length,
          strategies: strategies.length, strategy: strategyPick && { id: strategyPick.id, title: strategyPick.title, subtype: strategyPick.subtype, type_label: strategyPick.type_label, status: strategyPick.status, status_label: strategyPick.status_label },
          // "designated": an AI office or regulator, or a body recorded as responsible for, supervising or enforcing an instrument. Otherwise the bodies on record, without calling them lead.
          lead_institutions: { basis: designated.length ? 'designated' : 'recorded', total: (designated.length ? designated : institutions).length, items: (designated.length ? designated : institutions).slice(0, 3).map(leadItem) },
          last_checked: recs.map((r) => r.verification_at ?? r.last_verified_at).filter(Boolean).sort().pop() ?? null },
        in_force: pInForce, adopted: pAdopted, pipeline: pPipeline, guidance: pGuidance, ended: pEnded, not_recorded: pNotRecorded, eu_in_force: euInForce,
        official_sources: srcCount, neighbours,
      },
      country: { ...country, flag: flagOf(code), groups }, features: feats,
      counts: { legal: by((r) => r.kind === 'legal').length, policies: by((r) => r.kind === 'policy').length, proposals: by((r) => recordClass(r) === 'pipeline').length,
        institutions: institutions.length, consultations: by((r) => r.kind === 'consultation' && ['open', 'upcoming'].includes(r.status)).length, discussions: by((r) => r.kind === 'discussion').length },
      lastVerified: recs.map((r) => r.last_verified_at).filter(Boolean).sort().pop() ?? null,
      records: recs.length, sectionCap: SECTION_CAP,
      totals: { legal: legal.length, policy: policy.length, strategy: strategies.length, research: research.length, discussion: discussion.length, consultation: consultation.length, enforcement: enforcement.length, developments: developmentsTotal, sources: listedTotal },
      verification: { total: recs.length, verified: recs.filter((r) => PRIMARY.includes(r.verification_outcome)).length, unresolved: recs.filter((r) => UNRESOLVED.includes(r.verification_outcome)).length,
        last_at: recs.map((r) => r.verification_at).filter(Boolean).sort().pop() ?? null,
        by_outcome: [...outcomes].map(([o, n]) => ({ code: o, label: outcomeLabel(o === 'not_verified' ? null : o), group: VERIFICATION_OUTCOMES[o]?.group ?? 'not_verified', n })).sort((a, b) => b.n - a.n) },
      monitoring: { last_run: await latestRun(), dataset: await latestDataset() },
      sectors: V.records.shows('sectors') ? [...new Set(recs.flatMap((r) => r.sectors ?? []))] : [],
      tracker: [...legal, ...policy].filter((r) => r.kind === 'policy' || !PRE.includes(r.status)).slice(0, SECTION_CAP).map((r) => ({ id: r.id, title: r.title, kind: r.kind, type_label: r.type_label, status: r.status, status_label: r.status_label, implementation_state: r.implementation_state })),
      sources: { checks, listed, listedTotal },
      briefing: briefing && { ...briefing, data_cutoff: iso(briefing.data_cutoff), published_at: iso(briefing.published_at) },
      sections: {
        legal: cap(legal), strategy: cap(strategies), policy: cap(policy.filter((r) => !strategies.includes(r))), research: cap(research), discussion: cap(discussion),
        consultation: cap(consultation), enforcement: cap(enforcement), eu: cap(euRecs), euNational: cap(euNational),
      },
      institutions, commitments, developments: developments.map((d) => ({ ...d, record_verification_outcome: d.record_id ? recs.find((r) => r.id === d.record_id)?.verification_outcome ?? null : null })), implementation: await implementationTracker(db, { country: code }),
      coverage: cov ? { score: cov.score, parts: cov.parts, gaps: cov.gaps, sources: cov.sources, official: cov.official, last_document: cov.last_document } : null,
      findings, news: news.map((n) => ({ ...n, published_at: iso(n.published_at) })),
    });
  });

  // The state of regulation at a past date, reconstructed from each record's recorded milestone dates.
  app.get('/countries/:slug/at', async (c) => {
    const country = await countryBySlug(c.req.param('slug'));
    const date = isDate(c.req.query('date'));
    if (!country || !date) return c.json({ error: 'invalid' }, 400);
    const recs = (await db.query<any>(`SELECT r.id, r.kind, r.subtype, r.title, r.status, r.announced_on, r.introduced_on, r.adopted_on, r.published_on, r.in_force_on, r.applicable_on, r.ends_on FROM intel_records r WHERE ${PUB} AND r.country = $1 AND r.kind IN ('legal','policy')`, [country.code])).rows;
    const steps: [string, string][] = [['announced_on', 'announced'], ['introduced_on', 'introduced'], ['adopted_on', 'adopted'], ['published_on', 'published'], ['in_force_on', 'in_force'], ['applicable_on', 'fully_applicable']];
    const items = recs.map((r) => {
      const reached = steps.filter(([k]) => r[k] && r[k] <= date);
      const known = steps.filter(([k]) => r[k]);
      const at = reached.length ? reached[reached.length - 1]![1] : null;
      const ended = r.ends_on && r.ends_on <= date && ['repealed', 'withdrawn', 'superseded', 'vetoed', 'rejected', 'lapsed'].includes(r.status) ? r.status : null;
      return { id: r.id, kind: r.kind, title: r.title, current: r.status, at: ended ?? (r.kind === 'legal' ? at : at ? 'adopted' : null), basis: reached.map(([k]) => ({ field: k, date: r[k] })), unknown: !known.length };
    });
    cache(c);
    return c.json({ date, items, note: 'Reconstructed from the dates recorded for each instrument. Records without dates cannot be placed in time and are listed as unknown.' });
  });

  app.get('/records', async (c) => {
    const q = c.req.query();
    const { where, params, dateExpr: d } = recordWhere(q, V.records);
    const sort = recordOrder(q, d);
    const PAGE = Math.max(1, Math.min(50, Math.floor(Number(q.pageSize)) || 25));   // 25 per page; the explorer may ask for up to 50
    const page = Math.max(1, Math.min(400, Number(q.page) || 1));
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_records r WHERE ${where}`, params)).rows[0]!.n;
    const rows = (await db.query<any>(`SELECT ${LIST_COLS} FROM intel_records r LEFT JOIN countries c ON c.code = r.country LEFT JOIN intel_institutions i ON i.id = r.institution_id WHERE ${where} ORDER BY ${sort} LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`, params)).rows;
    cache(c, 120);
    // facets=1 (full explorer, 2 Dec 2026): counts per value of the explorer's filters, each counted under every other
    // filter but not its own (so a reader sees what choosing another value would give). Fields the public does not see
    // are left out (the completeness rule), as their filters are.
    const facets = q.facets === '1' ? await recordFacets(q) : undefined;
    return c.json({ items: rows.map(shape), total, page, pageSize: PAGE, ...(facets ? { facets } : {}) });
  });
  const FACET_DEFS: { name: string; params: string[]; expr: string; field?: string; array?: boolean }[] = [
    { name: 'country', params: ['country'], expr: 'r.country' },
    { name: 'kind', params: ['kind'], expr: 'r.kind' },
    { name: 'status', params: ['status'], expr: 'r.status' },
    { name: 'ai', params: ['ai'], expr: 'r.ai_relation' },
    { name: 'sector', params: ['sector'], expr: 'r.sectors', field: 'sectors', array: true },
    { name: 'theme', params: ['theme'], expr: 'r.themes', array: true },
    { name: 'year', params: ['year_from', 'year_to'], expr: `left(coalesce(r.adopted_on, r.published_on, r.introduced_on, r.announced_on), 4)` },
  ];
  async function recordFacets(q: Record<string, string>) {
    const out: Record<string, { code: string; label: string; n: number }[]> = {};
    const names = new Map((await db.query<{ code: string; name: string }>(`SELECT code, name FROM countries`)).rows.map((x) => [x.code, x.name]));
    const sectorName = new Map(SECTORS.map(([code, name]) => [code, name] as [string, string]));
    const themeName = new Map(THEMES.map(([code, name]) => [code, name] as [string, string]));
    const statusName = (code: string) => { for (const k of KINDS) { const v = (statusesFor(k as Kind) as Record<string, string>)[code]; if (v) return v; } return code; };
    const AI: Record<string, string> = { ai_specific: 'AI-specific', ai_provisions: 'AI provisions in a wider instrument', indirect: 'Indirectly relevant to AI' };
    for (const f of FACET_DEFS) {
      if (f.field && !V.records.shows(f.field)) continue;
      const rest = Object.fromEntries(Object.entries(q).filter(([k]) => !f.params.includes(k)));
      const { where, params } = recordWhere(rest, V.records);
      const v = f.array ? `unnest(${f.expr})` : f.expr;
      const rows = (await db.query<{ v: string; n: number }>(`SELECT v, count(*)::int AS n FROM (SELECT ${v} AS v FROM intel_records r WHERE ${where}) z WHERE v IS NOT NULL AND v <> '' GROUP BY v`, params)).rows;
      const label = (code: string) => f.name === 'country' ? names.get(code) ?? code : f.name === 'kind' ? code.charAt(0).toUpperCase() + code.slice(1) : f.name === 'status' ? statusName(code)
        : f.name === 'ai' ? AI[code] ?? code : f.name === 'sector' ? sectorName.get(code) ?? code : f.name === 'theme' ? themeName.get(code) ?? code : code;
      // What exists first (owner, 2 Dec 2026): the largest counts first; years in calendar order.
      out[f.name] = rows.map((x) => ({ code: x.v, label: label(x.v), n: x.n }))
        .sort((a, b) => (f.name === 'year' ? a.code.localeCompare(b.code) : b.n - a.n || a.label.localeCompare(b.label)));
    }
    return out;
  }

  app.get('/records/:id', async (c) => {
    const id = c.req.param('id');
    if (!/^[0-9a-f-]{36}$/.test(id)) return c.json({ error: 'invalid' }, 400);
    const r = (await db.query<any>(`SELECT r.*, c.name AS country_name, c.slug AS country_slug, i.name AS institution_name, i.id AS institution_ref FROM intel_records r LEFT JOIN countries c ON c.code = r.country
      LEFT JOIN intel_institutions i ON i.id = r.institution_id WHERE r.id = $1 AND r.deleted_at IS NULL`, [id])).rows[0];
    if (!r || (r.state !== 'published' && !r.merged_into)) return c.json({ error: 'not_found' }, 404);
    if (r.merged_into) return c.json({ merged_into: r.merged_into }, 301);
    // Records bulk-published from a research snapshot were not reviewed one by one by an editor: the page says so, until
    // an editor has reviewed this record against the primary source (M2.6, law_reviews); then the page shows the editor
    // wording, and the date of that review (never the editor's name).
    const editorReview = await publicReviewState(db, id);
    r.published_from_snapshot = editorReview ? editorReview.bulk : r.verification === 'human' && /^Snapshot /.test(String(r.verified_by ?? ''));
    r.editor_reviewed_on = editorReview?.reviewed_on ?? null;
    // Behind the configuration centre's publication switches (both off: the public wording is a DRAFT, M1.10 / M2.5).
    const dims = await publicVerification(db, 'intel_records', id);
    const brief = (await publicStatusBrief(db, [id])).get(id);
    for (const k of ['search', 'created_by', 'verified_by', 'state', 'deleted_at', 'merged_into', 'origin']) delete r[k]; // staff names and workflow columns stay internal
    const evidence = (await db.query<any>(`SELECT e.id, e.field, e.claim, e.quote, e.url, e.source_title, e.publisher, e.grade, e.published_on, e.retrieved_at, e.page, e.section, e.doc_hash, e.quote_found, e.human_verified, e.document_id
      FROM intel_evidence e WHERE e.record_id = $1 ORDER BY e.grade NULLS LAST, e.field, e.id`, [id])).rows.map((e) => ({ ...e, retrieved_at: iso(e.retrieved_at) }));
    const versions = (await db.query<any>(`SELECT version, changes, reason, actor, verification, at FROM intel_record_versions WHERE record_id = $1 ORDER BY version DESC`, [id])).rows.map((v) => ({ ...v, actor: /automatic|pipeline/.test(v.actor) ? v.actor : 'aipolicy editor', at: iso(v.at) }));
    const relationships = (await db.query<any>(`SELECT x.type, x.from_id, x.to_id, x.note, a.title AS from_title, b.title AS to_title, a.country AS from_country, b.country AS to_country FROM intel_relationships x
      JOIN intel_records a ON a.id = x.from_id JOIN intel_records b ON b.id = x.to_id WHERE (x.from_id = $1 OR x.to_id = $1) AND x.state = 'published' AND a.state = 'published' AND b.state = 'published'`, [id])).rows;
    const provisions = (await db.query<any>(`SELECT ref, heading, text_original, text_en, machine_translated, obligation_type, page, url FROM intel_provisions WHERE record_id = $1 ORDER BY sort`, [id])).rows;
    const targets = (await db.query<any>(`SELECT target, indicator, deadline, status, progress, source_url FROM intel_targets WHERE record_id = $1 ORDER BY deadline NULLS LAST`, [id])).rows;
    const milestones = (await db.query<any>(`SELECT kind, title, due_on, status, note, source_url FROM intel_milestones WHERE record_id = $1 AND state = 'published' ORDER BY due_on`, [id])).rows;
    const implementation = (await db.query<any>(`SELECT kind, title, happened_on, summary, source_url, related_record_id FROM intel_implementation WHERE record_id = $1 AND state = 'published' ORDER BY happened_on`, [id])).rows;
    const developments = (await db.query<any>(`SELECT headline, category, event_on, summary, source_url FROM intel_public_developments WHERE record_id = $1 ORDER BY coalesce(event_on, published_on) DESC`, [id])).rows;
    const documents = (await db.query<any>(`SELECT DISTINCT d.id, d.url, d.title, d.title_en, d.language, d.mime, d.pages, d.published_on, d.fetched_at, d.grade, s.name AS publisher,
        (SELECT count(*)::int FROM intel_document_versions v WHERE v.document_id = d.id) AS versions FROM intel_documents d LEFT JOIN news_sources s ON s.id = d.source_id
      WHERE d.record_id = $1 OR d.id IN (SELECT document_id FROM intel_evidence WHERE record_id = $1)`, [id])).rows.map((d) => ({ ...d, fetched_at: iso(d.fetched_at) }));
    const institutions = (await db.query<any>(`SELECT i.id, i.name, i.type, x.role FROM intel_record_institutions x JOIN intel_institutions i ON i.id = x.institution_id WHERE x.record_id = $1 AND i.state = 'published'`, [id])).rows;
    // Verification: the latest decision, every earlier run's outcome, and the source checks behind them.
    const runs = (await db.query<any>(`SELECT v.id, v.outcome, v.confidence_existence, v.confidence_status, v.confidence_implementation, v.check_ids, v.supported_fields, v.unresolved_fields, v.created_at, n.kind AS run_kind, n.period
      FROM intel_record_verifications v JOIN intel_verification_runs n ON n.id = v.run_id WHERE v.record_id = $1 ORDER BY v.created_at DESC, v.id DESC LIMIT 24`, [id])).rows;
    const checkRows = (await db.query<any>(`SELECT k.id, k.url, k.final_url, k.source_role, k.source_tier, k.checked_at, k.method, k.outcome, k.claims FROM intel_source_checks k
      WHERE k.record_id = $1 ORDER BY k.checked_at DESC, k.id DESC LIMIT 60`, [id])).rows;
    const latest = runs[0];
    const current = latest ? (latest.check_ids ?? []).map(Number) : [];
    const verification = {
      outcome: r.verification_outcome ?? null, label: outcomeLabel(r.verification_outcome), definition: (r.verification_outcome ? VERIFICATION_OUTCOMES[r.verification_outcome]?.definition : NOT_VERIFIED.definition) ?? null,
      group: r.verification_outcome ? VERIFICATION_OUTCOMES[r.verification_outcome]?.group ?? 'other' : 'not_verified', at: iso(r.verification_at),
      confidence: latest ? { existence: latest.confidence_existence, status: latest.confidence_status, implementation: latest.confidence_implementation } : null,
      supported_fields: latest?.supported_fields ?? [], unresolved_fields: latest?.unresolved_fields ?? [],
      history: runs.map((v) => ({ outcome: v.outcome, label: outcomeLabel(v.outcome), at: iso(v.created_at), run_kind: v.run_kind, period: v.period ?? null, sources_checked: (v.check_ids ?? []).length })),
      // The record page marks a date "confirmed in source" only where a quote covers it, so every supported quote is kept here.
      checks: checkRows.map((k) => ({ ...publicCheck(k, 24), current: current.includes(Number(k.id)) })),
    };
    const impl = (await db.query<{ s: string }>(`SELECT ${IMPL} AS s FROM intel_records r WHERE r.id = $1`, [id])).rows[0]!.s;
    for (const k of ['verification_outcome', 'verification_at']) delete r[k];
    // "What changed over time", compact: when, which fields, and the recorded reason. No values, no names.
    const HIDE = new Set(['version', 'updated_at', 'state', 'last_verified_at', 'verified_by', 'published_at', 'created_at', 'id', 'created_by', 'verification', 'search', 'origin']);
    const first = versions.length ? Math.min(...versions.map((v) => Number(v.version))) : null;
    const history = versions.map((v) => ({ version: Number(v.version), at: v.at as string | null, created: Number(v.version) === first, reason: (v.reason as string | null) ?? null,
      fields: Number(v.version) === first ? [] : (Array.isArray(v.changes) ? v.changes : []).map((x: any) => String(x?.field ?? '')).filter((f: string) => f && !HIDE.has(f) && V.records.shows(f)) }));
    cache(c, 120);
    return c.json({ record: shape({ ...r, verification_outcome: verification.outcome, verification_at: verification.at, implementation_state: impl, published_at: iso(r.published_at), created_at: iso(r.created_at) }), verification, evidence, versions, history, relationships, provisions, targets, milestones, implementation, developments, documents, institutions,
      ...(dims ? { verification_dimensions: dims } : {}), ...(brief ? { legal_status_brief: brief } : {}) });
  });

  // "Changes over time" (owner decision 18 Nov 2026, night, item 8): the published, applied changes of one record or
  // institution — its versions while published and the approved proposals behind them, with dates and sources. Pending
  // proposals, suggestions and detected events awaiting review are never included (intel/change-monitor.ts).
  for (const [seg, type] of [['records', 'intel_records'], ['institutions', 'intel_institutions']] as const) {
    app.get(`/${seg}/:id/timeline`, async (c) => {
      const id = c.req.param('id');
      if (!/^[0-9a-f-]{36}$/.test(id)) return c.json({ error: 'invalid' }, 400);
      const t = await publicLegalTimeline(db, type, id);
      if (!t) return c.json({ error: 'not_found' }, 404);
      const labels = t.kind ? (statusesFor(t.kind as Kind) as Record<string, string>) : {};
      const label = (f: string, v: unknown) => (f === 'status' && typeof v === 'string' ? labels[v] ?? v.replace(/_/g, ' ') : v);
      cache(c, 300);
      // A change of a field the completeness rule hides is not listed (its values would show what the field holds).
      const vis = seg === 'records' ? V.records : V.institutions;
      return c.json({ items: t.entries.map((e) => ({ ...e, fields: e.fields.filter((x) => vis.shows(x.field)).map((x) => ('to' in x ? { ...x, ...('from' in x ? { from: label(x.field, x.from) } : {}), to: label(x.field, x.to) } : x)) })) });
    });
  }

  // Policy diff tool: compare two versions of a record (fields) or two retrieved versions of a source document (text).
  app.get('/records/:id/diff', async (c) => {
    const id = c.req.param('id');
    if (!/^[0-9a-f-]{36}$/.test(id)) return c.json({ error: 'invalid' }, 400);
    const ok = (await db.query(`SELECT 1 FROM intel_records r WHERE r.id = $1 AND ${PUB}`, [id])).rows.length;
    if (!ok) return c.json({ error: 'not_found' }, 404);
    const docId = c.req.query('document');
    if (docId) {
      if (!/^[0-9a-f-]{36}$/.test(docId)) return c.json({ error: 'invalid' }, 400);
      const linked = (await db.query(`SELECT 1 FROM intel_documents d WHERE d.id = $1 AND (d.record_id = $2 OR d.id IN (SELECT document_id FROM intel_evidence WHERE record_id = $2))`, [docId, id])).rows.length;
      if (!linked) return c.json({ error: 'not_found' }, 404);
      const vs = (await db.query<{ id: number; text: string; fetched_at: string }>(`SELECT id, text, fetched_at FROM intel_document_versions WHERE document_id = $1 ORDER BY fetched_at`, [docId])).rows;
      const cur = (await db.query<{ text: string; fetched_at: string }>(`SELECT text, fetched_at FROM intel_documents WHERE id = $1`, [docId])).rows[0]!;
      const all = [...vs.map((v) => ({ id: String(v.id), text: v.text ?? '', at: iso(v.fetched_at) })), { id: 'current', text: cur.text ?? '', at: iso(cur.fetched_at) }];
      const a = all.find((v) => v.id === c.req.query('from')) ?? all[Math.max(0, all.length - 2)]!, b = all.find((v) => v.id === c.req.query('to')) ?? all[all.length - 1]!;
      const parts = diffWords(a.text.slice(0, 120_000), b.text.slice(0, 120_000)).map((p) => ({ t: p.added ? '+' : p.removed ? '-' : '=', v: p.value }));
      const summary = { added: parts.filter((p) => p.t === '+').reduce((n, p) => n + p.v.split(/\s+/).length, 0), removed: parts.filter((p) => p.t === '-').reduce((n, p) => n + p.v.split(/\s+/).length, 0) };
      return c.json({ type: 'document', versions: all.map(({ id, at }) => ({ id, at })), from: { id: a.id, at: a.at }, to: { id: b.id, at: b.at }, parts: compact(parts), summary,
        datesChanged: [...new Set((b.text.match(/\b(19|20)\d{2}-\d{2}-\d{2}\b|\b\d{1,2} [A-Z][a-z]+ (19|20)\d{2}\b/g) ?? []))].filter((d) => !a.text.includes(d)).slice(0, 20) });
    }
    const vs = (await db.query<any>(`SELECT version, snapshot, changes, reason, at FROM intel_record_versions WHERE record_id = $1 ORDER BY version`, [id])).rows;
    const from = Number(c.req.query('from')) || vs[Math.max(0, vs.length - 2)]?.version, to = Number(c.req.query('to')) || vs[vs.length - 1]?.version;
    const A = vs.find((v) => v.version === from)?.snapshot ?? {}, B = vs.find((v) => v.version === to)?.snapshot ?? {};
    const skip = new Set(['version', 'updated_at', 'state', 'last_verified_at', 'verified_by', 'published_at', 'created_at', 'id', 'created_by', 'verification']);
    const fields = [...new Set([...Object.keys(A), ...Object.keys(B)])].filter((k) => !skip.has(k) && V.records.shows(k) && JSON.stringify(A[k] ?? null) !== JSON.stringify(B[k] ?? null))
      .map((k) => ({ field: k, from: A[k] ?? null, to: B[k] ?? null, words: typeof A[k] === 'string' && typeof B[k] === 'string' && (A[k].length > 60 || B[k].length > 60) ? compact(diffWords(A[k], B[k]).map((p) => ({ t: p.added ? '+' : p.removed ? '-' : '=', v: p.value }))) : null }));
    return c.json({ type: 'record', versions: vs.map((v) => ({ version: v.version, reason: v.reason, at: iso(v.at) })), from, to, fields });
  });

  // ---------------------------------------------------------------- the public workbook's tables, live (owner, 24 Nov 2026)
  // Records and "Institutional Developments" exactly as the public monthly workbook builds them (intel/export-workbook.ts,
  // public scope: published rows only, internal columns left out), but from the database now, so that every format is
  // available between monthly runs: institutions as JSON, and both tables for R. Filters: the record explorer's (as
  // /export.csv) narrow the records; `country` also narrows the institutions and developments.
  const workbookTables = async (q: Record<string, string>) => {
    const data = await buildDataset(db, { scope: 'public' });
    const sheet = (name: string) => data.sheets.find((x) => x.name === name)!;
    const recs = sheet('Policy and Regulatory Records'), inst = sheet('Institutional Developments');
    const filters = exportFilters(q);
    let recordRows = recs.rows;
    if (Object.keys(filters).length) {
      const { where, params } = recordWhere(q, V.records);
      const ids = new Set((await db.query<{ id: string }>(`SELECT r.id FROM intel_records r LEFT JOIN countries c ON c.code = r.country WHERE ${where}`, params)).rows.map((r) => r.id));
      recordRows = recordRows.filter((r) => ids.has(r.id as string));
    }
    const cs = codes(q.country);
    const instRows = cs.length ? inst.rows.filter((r) => cs.includes(String(r.country_code ?? ''))) : inst.rows;
    return { filters, records: { columns: recs.columns, rows: recordRows }, institutions: { columns: inst.columns, rows: instRows } };
  };
  const intelFacts = () => liveFacts(db, { id: 'law-and-standards', status: 'in_development' }, { registryPublicMin: Number.MAX_SAFE_INTEGER, registryCellMin: Number.MAX_SAFE_INTEGER });
  app.get('/institutions/export.json', async (c) => {
    if (!(await hit(db, deps.cfg.hashSecret, 'intel-export', c.get('clientKey'), 30, 10))) return c.json({ error: 'rate_limited' }, 429);
    const q = c.req.query() as Record<string, string>;
    const cs = codes(q.country);
    const t = await workbookTables(cs.length ? { country: cs.join(',') } : {});
    const facts = await intelFacts();
    const terms = await datasetTerms(db, 'law-and-standards', { facts });
    const link = licenceLink(terms.licence);
    if (link) c.header('Link', link);
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Total-Count', String(t.institutions.rows.length));
    c.header('Content-Disposition', `attachment; filename="aipolicy-intelligence-hub-institutions-${new Date().toISOString().slice(0, 10)}.json"`);
    const cols = t.institutions.columns;
    return c.json({ dataset: 'law-and-standards', table: 'institutions', exported_at: new Date().toISOString(), version: facts.version, data_as_of: facts.data_as_of, filters: cs.length ? { country: cs.join(',') } : {},
      total: t.institutions.rows.length, licence: terms.licence, citation: terms.citation, fields: cols.map((x) => ({ name: x.header, description: x.desc })),
      institutions: t.institutions.rows.map((r) => Object.fromEntries(cols.map((x) => [x.header, jsonCell(r[x.key])]))) });
  });
  app.get('/export.r.zip', async (c) => {
    if (!(await hit(db, deps.cfg.hashSecret, 'intel-export', c.get('clientKey'), 30, 10))) return c.json({ error: 'rate_limited' }, 429);
    const q = c.req.query() as Record<string, string>;
    const t = await workbookTables(q);
    const facts = await intelFacts();
    const terms = await datasetTerms(db, 'law-and-standards', { facts });
    const link = licenceLink(terms.licence);
    if (link) c.header('Link', link);
    const table = (name: 'records' | 'institutions', file: string, title: string) => fieldsFor(db, 'law-and-standards', name, t[name].columns.map((x) => x.header))
      .then((fields) => ({ file, title, fields, rows: t[name].rows.map((r) => t[name].columns.map((x) => r[x.key])) }));
    const pkg = await rPackage({
      dataset: 'law-and-standards', name: await datasetName(db, 'law-and-standards'), version: facts.version, dataAsOf: facts.data_as_of, generatedAt: new Date(),
      tables: [await table('records', 'records.csv', 'Policy and Regulatory Records'), await table('institutions', 'institutions.csv', 'Institutional Developments')],
      filters: t.filters, licence: terms.licence, citation: terms.citation,
      sourceLicence: ['Official texts and other sources keep their own terms; each record links its official source (official_url), each', 'institution or development its own address (url).'],
      notes: ['The two tables have the columns of the public monthly workbook (Policy and Regulatory Records; Institutional Developments),',
        'built from the database at the moment of the download. The filters narrow the records; a country filter also narrows the institutions.',
        'Each record carries its own verification outcome; "not yet verified" means no check has been made, not a negative result.'],
      methodologyUrl: 'https://aipolicy.ai/intelligence-hub/methodology/',
    });
    return c.body(pkg.zip as unknown as ArrayBuffer, 200, zipResponseHeaders(pkg.filename, t.records.rows.length));
  });

  app.get('/institutions', async (c) => {
    const q = c.req.query();
    const params: unknown[] = [];
    const w = [`i.state = 'published'`, 'i.deleted_at IS NULL'];
    if (codes(q.country).length) { params.push(codes(q.country)); w.push(`i.country = ANY($${params.length}::text[])`); }
    if (q.type && q.type in INSTITUTION_TYPES) { params.push(q.type); w.push(`i.type = $${params.length}`); }
    if (q.q && q.q.trim().length >= 2) { params.push(`%${q.q.trim().slice(0, 80).replace(/[%_\\]/g, (m) => '\\' + m)}%`); w.push(`(i.name ILIKE $${params.length} OR i.original_name ILIKE $${params.length} OR i.mandate ILIKE $${params.length})`); }
    if (q.region && /^[A-Za-z ]{2,40}$/.test(q.region)) { params.push(q.region); w.push(`c.region = $${params.length}`); }
    // Linked instruments: published records that name the institution as their lead body or through a recorded role.
    const rows = (await db.query<any>(`SELECT i.id, i.name, i.original_name, i.type, i.country, c.name AS country_name, c.slug AS country_slug, c.region, i.mandate, i.supervisory_powers, i.enforcement_powers, i.website, i.established_on, i.status, i.last_verified_at,
      (SELECT count(*)::int FROM intel_records r WHERE ${PUB} AND (r.institution_id = i.id OR EXISTS (SELECT 1 FROM intel_record_institutions x WHERE x.record_id = r.id AND x.institution_id = i.id))) AS records,
      (SELECT coalesce(array_agg(DISTINCT x.role ORDER BY x.role) FILTER (WHERE x.role IS NOT NULL), '{}') FROM intel_record_institutions x JOIN intel_records r ON r.id = x.record_id WHERE x.institution_id = i.id AND ${PUB}) AS roles
      FROM intel_institutions i LEFT JOIN countries c ON c.code = i.country WHERE ${w.join(' AND ')} ORDER BY c.name NULLS FIRST, i.name LIMIT 500`, params)).rows;
    cache(c);
    return c.json({ items: rows.map((r) => inst({ ...r, last_verified_at: iso(r.last_verified_at), type_label: INSTITUTION_TYPES[r.type] ?? r.type })) });
  });

  app.get('/institutions/:id', async (c) => {
    const id = c.req.param('id');
    if (!/^[0-9a-f-]{36}$/.test(id)) return c.json({ error: 'invalid' }, 400);
    // The public columns, named: workflow and staff columns (state, who created or verified it, confidence, the
    // verification outcome the institution inherited at import) are not part of the answer.
    const i = (await db.query<any>(`SELECT i.id, i.country, c.name AS country_name, c.slug AS country_slug, i.name, i.original_name, i.type, i.mandate, i.legal_basis, i.responsibilities, i.supervisory_powers, i.enforcement_powers, i.powers_note,
        i.website, i.established_on, i.status, i.last_verified_at, i.published_at
      FROM intel_institutions i LEFT JOIN countries c ON c.code = i.country WHERE i.id = $1 AND i.state = 'published' AND i.deleted_at IS NULL`, [id])).rows[0];
    if (!i) return c.json({ error: 'not_found' }, 404);
    const records = (await db.query<any>(`SELECT ${LIST_COLS}, x.role FROM intel_record_institutions x JOIN intel_records r ON r.id = x.record_id LEFT JOIN countries c ON c.code = r.country LEFT JOIN intel_institutions i ON i.id = r.institution_id WHERE x.institution_id = $1 AND ${PUB}`, [id])).rows.map(shape);
    const evidence = (await db.query<any>(`SELECT field, quote, url, publisher, grade, retrieved_at FROM intel_evidence WHERE institution_id = $1`, [id])).rows;
    cache(c);
    return c.json({ institution: inst({ ...i, type_label: INSTITUTION_TYPES[i.type] ?? i.type, last_verified_at: iso(i.last_verified_at), published_at: iso(i.published_at) }), records, evidence: evidence.filter((e) => V.institutions.shows(e.field)) });
  });

  app.get('/developments', async (c) => {
    const q = c.req.query();
    const params: unknown[] = [];
    const w = ['true'];   // the view holds the public rule: published, and its record is published
    if (codes(q.country).length) { params.push(codes(q.country)); w.push(`d.country = ANY($${params.length}::text[])`); }
    if (q.group && /^[a-z_]+$/.test(q.group)) { params.push(q.group); w.push(`d.country IN (SELECT country FROM intel_group_members WHERE group_code = $${params.length})`); }
    if (q.region && /^[A-Za-z ]+$/.test(q.region)) { params.push(q.region); w.push(`d.country IN (SELECT code FROM countries WHERE region = $${params.length})`); }
    if (list(q.category).length) { params.push(list(q.category)); w.push(`d.category = ANY($${params.length}::text[])`); }
    if (q.sector && /^[a-z_]+$/.test(q.sector) && V.developments.shows('sectors')) { params.push(q.sector); w.push(`$${params.length} = ANY(d.sectors)`); }
    if (q.institution && /^[0-9a-f-]{36}$/.test(q.institution) && V.developments.shows('institution_id')) { params.push(q.institution); w.push(`d.institution_id = $${params.length}::uuid`); }
    if (isDate(q.since)) { params.push(q.since); w.push(`coalesce(d.event_on, d.published_on) >= $${params.length}`); }
    if (isDate(q.until)) { params.push(q.until); w.push(`coalesce(d.event_on, d.published_on) <= $${params.length}`); }
    if (q.q && q.q.trim().length >= 2) { params.push(`%${q.q.trim().slice(0, 80).replace(/[%_\\]/g, (m) => '\\' + m)}%`); w.push(`(d.headline ILIKE $${params.length} OR d.summary ILIKE $${params.length})`); }
    // verified=1: only developments whose record has a verified outcome: against a primary source, or by several
    // independent sources (the main public feed). Each item carries its record's exact outcome, and `verified` says
    // the same thing as that filter (it is the record's outcome, not the fact that an editor published the item).
    const all = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_public_developments d WHERE ${w.join(' AND ')}`, params)).rows[0]!.n;
    if (q.verified === '1') w.push(`d.record_id IN (SELECT r.id FROM intel_records r WHERE ${PUB} AND r.verification_outcome IN (${inList(VERIFIED)}))`);
    const size = Math.max(1, Math.min(PAGE, Number(q.limit) || PAGE));
    const page = Math.max(1, Math.min(400, Number(q.page) || 1));
    const where = w.join(' AND ');
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_public_developments d WHERE ${where}`, params)).rows[0]!.n;
    const rows = (await db.query<any>(`SELECT d.id, d.headline, d.country, c.name AS country_name, c.slug AS country_slug, c.region, d.category, d.institution_name, ii.name AS institution, d.event_on, d.published_on, d.summary,
        d.significance, d.status_after, d.record_id, r.title AS record_title, r.verification_outcome AS record_verification_outcome, r.verification_at AS record_verification_at, d.source_url, d.source_title, d.grade, d.confidence, coalesce(r.verification_outcome IN (${inList(VERIFIED)}), false) AS verified, d.last_checked_at, d.sectors
      FROM intel_public_developments d LEFT JOIN countries c ON c.code = d.country JOIN intel_records r ON r.id = d.record_id LEFT JOIN intel_institutions ii ON ii.id = d.institution_id
      WHERE ${where} ORDER BY coalesce(d.event_on, d.published_on) DESC NULLS LAST, d.created_at DESC LIMIT ${size} OFFSET ${(page - 1) * size}`, params)).rows;
    cache(c, 120);
    return c.json({ items: rows.map((r) => dev({ ...r, last_checked_at: iso(r.last_checked_at), record_verification_at: iso(r.record_verification_at), record_verification_label: r.record_id ? outcomeLabel(r.record_verification_outcome) : null, category_label: DEVELOPMENT_CATEGORIES[r.category] ?? r.category })), total, totalUnfiltered: all, page, pageSize: size });
  });

  app.get('/calendar', async (c) => { cache(c); return c.json({ items: await calendar(db, { from: isDate(c.req.query('from')), to: isDate(c.req.query('to')), country: codes(c.req.query('country'))[0] }) }); });
  app.get('/implementation', async (c) => { cache(c); return c.json({ items: await implementationTracker(db, { country: codes(c.req.query('country'))[0] }) }); });

  app.get('/international', async (c) => {
    const agreements = (await db.query<any>(`SELECT ${LIST_COLS} FROM intel_records r LEFT JOIN countries c ON c.code = r.country LEFT JOIN intel_institutions i ON i.id = r.institution_id WHERE ${PUB} AND r.kind = 'agreement' ORDER BY r.adopted_on DESC NULLS LAST`)).rows.map(shape);
    const commitments = (await db.query<any>(`SELECT m.country, c.name AS country_name, c.slug, m.framework, m.role, m.status, m.signed_on, m.ratified_on, m.agreement_id, m.source_url FROM intel_commitments m JOIN countries c ON c.code = m.country WHERE m.state = 'published' ORDER BY m.framework, c.name`)).rows;
    const groups = (await db.query<any>(`SELECT g.code, g.name, g.kind, g.definition, g.source_url, count(m.country)::int AS members FROM intel_groups g LEFT JOIN intel_group_members m ON m.group_code = g.code WHERE g.kind = 'organisation' GROUP BY g.code ORDER BY g.name`)).rows;
    cache(c);
    return c.json({ agreements, commitments, organisations: groups });
  });

  // While sectors are hidden for both records and developments (the completeness rule) there is no public view by
  // sector: the list is empty and a sector page answers 404.
  const sectorsShown = () => V.records.shows('sectors') || V.developments.shows('sectors');
  app.get('/sectors', async (c) => {
    if (!sectorsShown()) { cache(c); return c.json({ items: [] }); }
    const rows = (await db.query<any>(`SELECT s.code, s.name, (SELECT count(*)::int FROM intel_records r WHERE ${PUB} AND s.code = ANY(r.sectors)) AS records,
      (SELECT count(DISTINCT r.country)::int FROM intel_records r WHERE ${PUB} AND s.code = ANY(r.sectors)) AS countries,
      (SELECT count(*)::int FROM intel_public_developments d WHERE d.state = 'published' AND s.code = ANY(d.sectors)) AS developments FROM intel_sectors s ORDER BY s.sort`)).rows;
    cache(c);
    return c.json({ items: rows });
  });
  app.get('/sectors/:code', async (c) => {
    const s = sectorsShown() ? (await db.query<any>(`SELECT code, name, description FROM intel_sectors WHERE code = $1`, [c.req.param('code')])).rows[0] : null;
    if (!s) return c.json({ error: 'not_found' }, 404);
    const records = (await db.query<any>(`SELECT ${LIST_COLS} FROM intel_records r LEFT JOIN countries c ON c.code = r.country LEFT JOIN intel_institutions i ON i.id = r.institution_id WHERE ${PUB} AND $1 = ANY(r.sectors) ORDER BY c.name NULLS FIRST, r.kind`, [s.code])).rows.map(shape);
    const developments = (await db.query<any>(`SELECT d.id, d.headline, d.country, d.category, d.event_on, d.record_id FROM intel_public_developments d WHERE d.state = 'published' AND $1 = ANY(d.sectors) ORDER BY coalesce(d.event_on, d.published_on) DESC LIMIT 50`, [s.code])).rows;
    const institutions = (await db.query<any>(`SELECT DISTINCT i.id, i.name, i.type, i.country FROM intel_institutions i JOIN intel_record_institutions x ON x.institution_id = i.id JOIN intel_records r ON r.id = x.record_id WHERE ${PUB} AND $1 = ANY(r.sectors) AND i.state = 'published'`, [s.code])).rows;
    cache(c);
    return c.json({ sector: s, records, developments, institutions, controversies: records.filter((r) => ['court', 'enforcement'].includes(r.kind)) });
  });

  app.get('/compare', async (c) => {
    const cs = codes(c.req.query('countries')).slice(0, 12);
    const gs = list(c.req.query('groups'), /^[a-z0-9_]{2,40}$/).filter((g) => GROUPS.some((x) => x.code === g)).slice(0, 8);
    if (!cs.length && !gs.length) return c.json({ error: 'invalid', hint: 'countries=AL,RS or groups=western_balkans,eu' }, 400);
    const cmp: { countries: any[]; dimensions: Record<string, string> } = cs.length ? await compareCountries(db, cs) : { countries: [], dimensions: {} };
    if (cmp.countries.length) {
      const v = new Map((await db.query<{ country: string; total: number; verified: number; unresolved: number }>(`SELECT r.country, count(*)::int AS total, count(*) FILTER (WHERE r.verification_outcome IN (${inList(PRIMARY)}))::int AS verified,
        count(*) FILTER (WHERE r.verification_outcome IN (${inList(UNRESOLVED)}))::int AS unresolved FROM intel_records r WHERE ${PUB} AND r.country = ANY($1::text[]) GROUP BY r.country`, [cmp.countries.map((x) => x.code)])).rows.map((x) => [x.country, x]));
      for (const x of cmp.countries) x.dims.verification = { value: v.get(x.code)?.verified ?? 0, of: v.get(x.code)?.total ?? 0, unresolved: v.get(x.code)?.unresolved ?? 0 };
      cmp.dimensions = { ...cmp.dimensions, verification: 'Verification coverage' };
      // The comparison page's lead: counts and named instruments from each jurisdiction's own published records.
      const prof = await compareProfiles(db, cmp.countries.map((x) => x.code));
      for (const x of cmp.countries) {
        const p = prof[x.code];
        if (!p) continue;
        x.flag = flagOf(x.code);
        x.profile = { ...p,
          ai_law: { ...p.ai_law, records: p.ai_law.records.map((r: any) => ({ ...r, status_label: r.status ? LEGAL_STATUSES[r.status]?.label ?? r.status : null })) },
          strategy: { ...p.strategy, records: p.strategy.records.map((r: any) => ({ ...r, status_label: r.status ? POLICY_STATUSES[r.status] ?? r.status : null })) },
          lead_institutions: { ...p.lead_institutions, items: p.lead_institutions.items.map((i: any) => ({ ...i, type_label: i.type && i.type !== 'other' ? INSTITUTION_TYPES[i.type] ?? i.type : null })) },
          themes: p.themes.map((code: string) => ({ code, label: THEMES.find((t) => t[0] === code)?.[1] ?? code.replace(/_/g, ' ') })) };
      }
    }
    cache(c);
    return c.json({ ...cmp, definitions: COMPARE_DEFINITIONS, profile_definitions: COMPARE_PROFILE_DEFINITIONS, ...(gs.length ? await compareRegions(db, gs) : {}) });
  });
  // What changed in the latest completed monthly monitoring run: four short lists of PUBLISHED records. The window is the
  // run itself (started_at to finished_at). Before the first run there is nothing to report from a run, so the answer says
  // so (`run: null`) and gives, separately, what the database knows on its own for the last 31 days.
  app.get('/changes', async (c) => {
    const CAP = 10;
    const COLS = `r.id, r.title, r.country, c.name AS country_name, c.slug AS country_slug, r.kind, r.status`;
    const FROM = `FROM intel_records r LEFT JOIN countries c ON c.code = r.country`;
    const ENDED = ['repealed', 'withdrawn', 'superseded', 'expired', 'vetoed', 'rejected', 'lapsed'];
    const item = (r: any) => ({ id: r.id, title: r.title, country: r.country, country_name: r.country_name ?? null, country_slug: r.country_slug ?? null, date: iso(r.date),
      status_label: r.status ? (statusesFor(r.kind as Kind) as Record<string, string>)[r.status] ?? r.status : null, ...(r.outcome ? { verification_outcome: r.outcome, verification_label: outcomeLabel(r.outcome) } : {}) });
    const listOf = async (where: string, date: string, params: unknown[], extra = '') => ({
      total: (await db.query<{ n: number }>(`SELECT count(*)::int AS n ${FROM} WHERE ${where}`, params)).rows[0]!.n,
      items: (await db.query<any>(`SELECT ${COLS}, ${date} AS date${extra} ${FROM} WHERE ${where} ORDER BY date DESC NULLS LAST, r.title LIMIT ${CAP}`, params)).rows.map(item) });
    const settings = await monthlySettings(db);
    const next = nextScheduled(new Date(), settings);
    const schedule = { enabled: settings.enabled, next_run_at: next ? next.toISOString() : null };
    const run = (await db.query<any>(`SELECT period, status, started_at, finished_at FROM intel_verification_runs WHERE kind = 'monthly' AND status IN ('completed','partial') AND started_at IS NOT NULL ORDER BY coalesce(finished_at, started_at) DESC NULLS LAST LIMIT 1`)).rows[0];
    cache(c, 300);
    if (!run) {
      const DAYS = 31;
      const since = new Date(Date.now() - DAYS * 864e5);
      return c.json({ run: null, schedule, cap: CAP, since_publication: { days: DAYS, since: since.toISOString(),
        note: 'No monthly monitoring run has completed yet. These lists are not the result of a run: they are the records first published, and the records whose latest verification decision is "verified against a primary source", in the last 31 days.',
        published: await listOf(`${PUB} AND r.published_at >= $1`, 'r.published_at', [since]),
        verified_primary: await listOf(`${PUB} AND r.verification_outcome = 'verified_primary' AND r.verification_at >= $1`, 'r.verification_at', [since], ', r.verification_outcome AS outcome') } });
    }
    const p = [run.started_at, run.finished_at ?? new Date()];
    // A version written in the window, for a record that was already published before it (new records have their own list).
    const V = `(SELECT max(v.at) FROM intel_record_versions v WHERE v.record_id = r.id AND v.at >= $1 AND v.at <= $2)`;
    // A verified decision made in the window, where the decision before it (if any) was not a verified one.
    const D = `(SELECT d.created_at FROM intel_record_verifications d WHERE d.record_id = r.id AND d.created_at >= $1 AND d.created_at <= $2 AND d.outcome IN (${inList(VERIFIED)})
      AND coalesce((SELECT b.outcome FROM intel_record_verifications b WHERE b.record_id = r.id AND (b.created_at < d.created_at OR (b.created_at = d.created_at AND b.id < d.id)) ORDER BY b.created_at DESC, b.id DESC LIMIT 1), 'none') NOT IN (${inList(VERIFIED)})
      ORDER BY d.created_at DESC LIMIT 1)`;
    // The recorded status moved to an ended one in the window. The record itself is still published.
    const E = `(SELECT max(v.at) FROM intel_record_versions v WHERE v.record_id = r.id AND v.at >= $1 AND v.at <= $2
      AND EXISTS (SELECT 1 FROM jsonb_array_elements(v.changes) e WHERE e->>'field' = 'status' AND e->>'to' IN (${inList(ENDED)})))`;
    // Records taken out of publication in the window are counted, never listed: an unpublished record is not shown anywhere.
    const unpublished = (await db.query<{ n: number }>(`SELECT count(DISTINCT r.id)::int AS n FROM intel_records r JOIN intel_record_versions v ON v.record_id = r.id
      WHERE v.at >= $1 AND v.at <= $2 AND NOT (${PUB}) AND EXISTS (SELECT 1 FROM jsonb_array_elements(v.changes) e WHERE e->>'field' = 'state' AND e->>'from' = 'published' AND e->>'to' <> 'published')`, p)).rows[0]!.n;
    return c.json({
      run: { period: run.period, status: run.status, started_at: iso(run.started_at), finished_at: iso(run.finished_at) }, schedule, cap: CAP,
      new: await listOf(`${PUB} AND r.published_at >= $1 AND r.published_at <= $2`, 'r.published_at', p),
      changed: await listOf(`${PUB} AND (r.published_at IS NULL OR r.published_at < $1) AND ${V} IS NOT NULL`, V, p),
      newly_verified: await listOf(`${PUB} AND r.verification_outcome IN (${inList(VERIFIED)}) AND ${D} IS NOT NULL`, D, p, ', r.verification_outcome AS outcome'),
      ended: { ...(await listOf(`${PUB} AND r.status IN (${inList(ENDED)}) AND ${E} IS NOT NULL`, E, p)), unpublished },
    });
  });

  app.get('/convergence', async (c) => { cache(c, 600); return c.json(await convergence(db)); });
  app.get('/trends', async (c) => { cache(c, 600); return c.json(await trends(db)); });
  app.get('/graph', async (c) => { cache(c, 300); return c.json(await graph(db, { country: codes(c.req.query('country'))[0] })); });

  app.get('/search', async (c) => {
    const q = (c.req.query('q') ?? '').trim().slice(0, 200);
    if (q.length < 2) return c.json({ records: [], institutions: [], countries: [], developments: [] });
    if (!(await hit(db, deps.cfg.hashSecret, 'intel-search', c.get('clientKey'), 120, 10))) return c.json({ error: 'rate_limited' }, 429);
    const f: Filters = { country: codes(c.req.query('country')), kind: list(c.req.query('kind')), sector: c.req.query('sector') || undefined };
    cache(c, 60);
    // Public search is keyword/index only: no AI call per anonymous query. Semantic re-ranking runs only when an
    // administrator switches it on (Cost Control Centre, OFF by default), through the gateway, on the operational
    // ledger (task intel.search, itself seeded off by migration 268).
    const semantic = (await readBudget(db)).controls.publicSemanticSearch;
    return c.json(await searchAll(db, semantic ? deps.ai ?? null : null, q, f));
  });

  // Ask Intelligence Hub, merged into Ask aipolicy (Phase 5): ONE assistant, one ledger. This address stays as an ALIAS of
  // POST /v1/research-assistant/answer: the same handler, the same server-side entitlement check (401 signed out, 403
  // subscription_required), the same limits, retrieval and Ask ledger; its answers carry `alias_of`.
  app.post('/ask', askHandler(deps, 'hub'));

  const reportSchema = z.object({ title: z.string().max(200).optional(), countries: z.array(z.string()).max(60).optional(), groups: z.array(z.string()).max(8).optional(), sectors: z.array(z.string()).max(8).optional(),
    kinds: z.array(z.string()).max(8).optional(), from: z.string().max(10).optional(), to: z.string().max(10).optional(), format: z.enum(['json', 'docx']).optional() }).strict();
  app.post('/reports', async (c) => {
    const body = reportSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    if (!(await hit(db, deps.cfg.hashSecret, 'intel-report', c.get('clientKey'), 30, 60))) return c.json({ error: 'rate_limited' }, 429);
    const b = body.data;
    try {
      const rep = await buildReport(db, { ...b, countries: codes(b.countries?.join(',')), groups: (b.groups ?? []).filter((g) => GROUPS.some((x) => x.code === g)), sectors: (b.sectors ?? []).filter((s) => SECTORS.some(([x]) => x === s)), from: isDate(b.from), to: isDate(b.to) });
      if (b.format === 'docx') {
        const buf = await reportDocx(rep);
        return new Response(new Uint8Array(buf), { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'Content-Disposition': `attachment; filename="aipolicy-intelligence-report-${rep.extracted_at.slice(0, 10)}.docx"` } });
      }
      return c.json(rep);
    } catch (e) { return c.json({ error: (e as any).code ?? 'failed', message: (e as Error).message }, 400); }
  });

  // Export of the record explorer's current filter (same parameters as /records). The CSV ends with a citation line and
  // a methodology line, after a blank row, so the header stays in the first row for spreadsheet and statistics software.
  const exportRecords = (fmt: 'csv' | 'json') => async (c: any) => {
    if (!(await hit(db, deps.cfg.hashSecret, 'intel-export', c.get('clientKey'), 30, 10))) return c.json({ error: 'rate_limited' }, 429);
    const q = c.req.query() as Record<string, string>;
    const { where, params } = recordWhere(q, V.records);
    const rows = (await db.query<any>(`SELECT r.id, r.country, c.name AS country_name, r.kind, r.subtype, r.title, r.original_title, r.original_language, r.status, r.ai_relation, r.binding, r.announced_on, r.introduced_on, r.adopted_on, r.published_on, r.in_force_on, r.applicable_on,
        r.official_url, r.sectors, r.themes, r.summary, r.analysis_origin, r.confidence, r.evidence_grade, r.verification, r.last_verified_at, r.verification_outcome, r.verification_at, ${IMPL} AS implementation_state,
        (SELECT array_agg(DISTINCT e.url) FROM intel_evidence e WHERE e.record_id = r.id) AS sources
      FROM intel_records r LEFT JOIN countries c ON c.code = r.country WHERE ${where} ORDER BY r.country, r.kind, r.title LIMIT 20000`, params)).rows
      .map((r) => omitHidden(V.records, { ...r, ...publicBinding(r), last_verified_at: iso(r.last_verified_at), verification_at: iso(r.verification_at), verification_outcome: r.verification_outcome ?? 'not_verified', verification_label: outcomeLabel(r.verification_outcome) } as Record<string, any>));
    const site = deps.cfg.publicSiteUrl.replace(/\/$/, '');
    const at = new Date().toISOString();
    const filters = Object.fromEntries(Object.entries(q).filter(([k, v]) => v && !['page', 'sort'].includes(k)).map(([k, v]) => [k, String(v).slice(0, 120)]));
    const citation = `AIPolicy (${at.slice(0, 4)}). AI Law & Standards Database: filtered export of ${rows.length} published record${rows.length === 1 ? '' : 's'}, extracted ${at.slice(0, 10)}. ${site}/intelligence-hub/`;
    const methodology = `Each record carries its own verification outcome; "not_verified" means not yet verified against the primary source. Definitions and limits: ${site}/intelligence-hub/methodology/`;
    const meta = { source: 'aipolicy Intelligence Hub', extracted_at: at, citation, methodology, licence_note: 'Records are facts with their sources; summaries marked analysis_origin = ai are machine-drafted. Methodology: /intelligence-hub/methodology/', filters, count: rows.length };
    c.header('Content-Disposition', `attachment; filename="aipolicy-intelligence-hub-${at.slice(0, 10)}.${fmt}"`);
    cache(c, 300);
    // Licence and recommended citation of the database (migration 065). The CSV carries the licence as a Link header
    // (RFC 8288); its body is unchanged (the citation and methodology lines below the table were already there).
    const terms = await datasetTerms(db, 'law-and-standards');
    const link = licenceLink(terms.licence);
    if (link) c.header('Link', link);
    if (fmt === 'json') return c.json({ meta, licence: terms.licence, citation: terms.citation, records: rows });
    const cols = ['id', 'country', 'country_name', 'kind', 'subtype', 'title', 'original_title', 'status', 'ai_relation', 'binding', 'announced_on', 'introduced_on', 'adopted_on', 'published_on', 'in_force_on', 'applicable_on', 'official_url', 'sectors', 'themes',
      'implementation_state', 'verification_outcome', 'verification_label', 'verification_at', 'confidence', 'last_verified_at', 'sources'].filter((k) => V.records.shows(k));
    const lines = [cols.join(','), ...rows.map((r) => cols.map((k) => csvCell(r[k])).join(',')), '', `${csvCell('Citation')},${csvCell(citation)}`, `${csvCell('Methodology')},${csvCell(methodology)}`];
    return c.body('﻿' + lines.join('\r\n'), 200, { 'Content-Type': 'text/csv; charset=utf-8' });
  };
  app.get('/export.csv', exportRecords('csv'));
  app.get('/export.json', exportRecords('json'));

  app.get('/briefings', async (c) => {
    const code = codes(c.req.query('country'))[0];
    const b = (await db.query<any>(`SELECT id, scope, country, title, content, data_cutoff, published_at, ai_model FROM intel_briefings WHERE status = 'published' AND scope = $1 ${code ? 'AND country = $2' : ''} ORDER BY published_at DESC LIMIT 1`, code ? ['country', code] : ['global'])).rows[0];
    cache(c);
    return c.json({ briefing: b ? { ...b, data_cutoff: iso(b.data_cutoff), published_at: iso(b.published_at) } : null });
  });

  return app;
}

/** Merge runs of the same type and cap very long unchanged runs, so a diff stays small. */
function compact(parts: { t: string; v: string }[]) {
  const out: { t: string; v: string }[] = [];
  for (const p of parts) { const last = out[out.length - 1]; if (last && last.t === p.t) last.v += p.v; else out.push({ ...p }); }
  return out.map((p) => (p.t === '=' && p.v.length > 600 ? { t: '=', v: `${p.v.slice(0, 250)} … ${p.v.slice(-250)}` } : p));
}
