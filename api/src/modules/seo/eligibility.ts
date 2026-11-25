// Indexing eligibility (docs/SEO-ARCHITECTURE.md §2.2, SEO programme WP-2). ONE place decides, per dataset, what the
// website may build and index; the site build reads the decision (GET /v1/seo/manifest) and never decides by itself.
//
//   eligible   a static page, listed in the sitemap, index,follow
//   noindex    "built but not eligible": a static page with noindex,follow, not in the sitemap (users can open it, links
//              are followed). Each carries the reason codes that hold it back.
//   excluded   no public page: not in the manifest at all (unpublished, deleted, held by the source audit, merged —
//              a merged record is listed only as a redirect to the record that survives).
//
// Every rule requires the record to be PUBLISHED (the same publication filter as the public API) and not deleted. Records
// that failed the source audit of 24 Nov 2026 left publication; the audit's holds are checked again here (Law & Standards,
// by title and country) so a held record can never become a page even if it is published again by mistake.
// The Bias Registry's reports are NEVER eligible (not even listed); only its aggregate pages are pages of the site.
//
// Shared-module rule (scripts/check-boundaries.mjs R4): this file reads the legacy tables in SQL and imports no dataset
// folder. The few constants that belong to a dataset (the Incident Map's required fields and its "position required"
// rule, the source audit's holds) are passed in as an EligibilityContext by src/seo-context.ts.
import crypto from 'node:crypto';
import type { Db } from '../../db.js';
import { OBSERVATORY_DEFS } from '../datasets/index.js';
import { publicFields } from '../observatory/public.js';
import type { ObservatoryDef } from '../observatory/types.js';

export interface EligibilityContext {
  /** The Incident Map's fields required for publication (incidents/constants.ts REQUIRED_FIELDS). */
  incidentRequired: readonly string[];
  /** Whether a case in this status group must state the subject's position (incidents/constants.ts positionRequired). */
  positionRequired: (statusGroup: string | null) => boolean;
  /** Law & Standards rows held by the source audit of 24 Nov 2026 (intel/snapshot-publish.ts sourceAuditHolds). */
  lawAuditHolds: { country: string | null; title: string; target_type: string }[];
  /** Whether the public sees Law & Standards sectors at all (the completeness rule, v1.14.21: while the sectors field is
   *  hidden for both records and developments, a sector page answers 404, so no sector page is built or indexed). Absent:
   *  sectors are judged by their record count only. */
  hubSectorsShown?: (db: Db) => Promise<boolean>;
}

/** Minimums of §2.2, in one place (tests and docs refer to these). */
export const MIN = {
  incidentText: 300,        // summary + what_the_system_did, characters
  lawSummary: 120,
  observatorySummary: 120,
  observatoryFilledShare: 0.5,
  governanceJurisdictionObservations: 3,
  governanceIndicatorObservations: 1,
  sectorRecords: 3,
  countryItems: 3,
  researchAbstract: 150,
  newsSectionArticles: 3,
} as const;
export const VERIFIED_OUTCOMES = ['verified_primary', 'verified_multiple'];
export const INCIDENT_GRADES = ['A', 'B', 'C'];

export interface SeoItem { id: string; key: string; lastmod: string | null; reasons?: string[] }
export interface SeoDataset {
  dataset: string;
  /** The rule in one line (shown in the manifest so the build log can explain itself). */
  rule: string;
  /** The static page of a record (WP-5); {key} is replaced by the item's key. null: no static page for this dataset. */
  path_template: string | null;
  /** The live query template that serves every published record (app and records published after the last build). */
  query_template: { path: string; param: string } | null;
  eligible: SeoItem[];
  noindex: SeoItem[];
  merged: { from_id: string; from_key: string; to_id: string; to_key: string }[];
}

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
const filled = (v: unknown) => v != null && !(typeof v === 'string' && v.trim() === '') && !(Array.isArray(v) && v.length === 0);
const len = (v: unknown) => (typeof v === 'string' ? v.trim().length : 0);
/** Title as compared for duplicates: folded accents, lower case, words only. */
export const normTitle = (s: string | null | undefined) => String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Two eligible records with the same normalised title and country: the first published stays eligible, the others are
 * held back as noindex until a person decides (a dedup review item). Works on the eligible list in place.
 */
function holdDuplicates<T extends SeoItem & { _dup: string; _order: string }>(eligible: T[], noindex: SeoItem[]): T[] {
  const seen = new Map<string, string>();
  const keep: T[] = [];
  for (const it of [...eligible].sort((a, b) => a._order.localeCompare(b._order) || a.id.localeCompare(b.id))) {
    const first = seen.get(it._dup);
    if (first && it._dup) noindex.push(strip({ ...it, reasons: [`possible_duplicate_of:${first}`] }));
    else { seen.set(it._dup, it.id); keep.push(it); }
  }
  return keep;
}
const strip = (x: SeoItem): SeoItem => ({ id: x.id, key: x.key, lastmod: x.lastmod, ...(x.reasons?.length ? { reasons: x.reasons } : {}) });
const order = (v: unknown) => (v ? new Date(v as string).toISOString() : '9999');
function finish(base: Omit<SeoDataset, 'eligible' | 'noindex' | 'merged'>, items: (SeoItem & { _dup: string; _order: string })[], merged: SeoDataset['merged'] = []): SeoDataset {
  const noindex: SeoItem[] = items.filter((i) => i.reasons?.length).map(strip);
  const eligible = holdDuplicates(items.filter((i) => !i.reasons?.length), noindex).map(strip);
  const byId = (a: SeoItem, b: SeoItem) => a.id.localeCompare(b.id);
  return { ...base, eligible: eligible.sort(byId), noindex: noindex.sort(byId), merged };
}
async function datasetLive(db: Db, id: string) {
  return (await db.query<{ status: string }>(`SELECT status FROM ds_datasets WHERE id = $1`, [id])).rows[0]?.status === 'in_development';
}

// ------------------------------------------------------------------ Incident Map (im_cases)
export async function incidentEligibility(db: Db, ctx: EligibilityContext): Promise<SeoDataset> {
  const base = { dataset: 'incident-map', rule: `published; required fields; summary + what the system did ≥ ${MIN.incidentText} characters; a source with an address; evidence grade A–C; subject's position when not established; not a private individual; not merged; not a duplicate`,
    path_template: '/registry/incident-map/case/{key}/', query_template: { path: '/registry/incident-map/case/', param: 'id' } };
  if (!(await datasetLive(db, 'incident-map'))) return { ...base, eligible: [], noindex: [], merged: [] };
  const rows = (await db.query<any>(`SELECT c.*, (SELECT count(*)::int FROM im_sources s WHERE s.case_id = c.id AND coalesce(trim(s.url), '') <> '') AS source_urls
    FROM im_cases c WHERE c.state = 'published' AND c.merged_into IS NULL`)).rows;
  const items = rows.map((c) => {
    const reasons: string[] = [];
    if (ctx.incidentRequired.some((f) => !filled(c[f])) || !filled(c.harm_types)) reasons.push('missing_required_fields');
    if (len(c.summary) + len(c.what_the_system_did) < MIN.incidentText) reasons.push('short_text');
    if (!c.source_urls) reasons.push('no_source_url');
    if (!INCIDENT_GRADES.includes(c.evidence_grade)) reasons.push('evidence_grade');
    if (ctx.positionRequired(c.status_group) && !filled(c.subject_position)) reasons.push('no_subject_position');
    if (c.deployer_type === 'private_individual' || c.deployer_type === 'individual') reasons.push('private_individual');
    if (filled(c.hold_reason)) reasons.push('held');
    const lastmod = [c.public_updated_at, c.published_at, c.first_published_at].filter(Boolean).map((d) => iso(d)!).sort().at(-1) ?? null;
    return { id: c.id, key: String(c.id).toLowerCase(), lastmod, reasons, _dup: `${normTitle(c.title)}|${c.country ?? ''}`, _order: order(c.first_published_at) };
  });
  const merged = (await db.query<any>(`SELECT d.id AS from_id, k.id AS to_id FROM im_cases d JOIN im_cases k ON k.id = d.merged_into
    WHERE d.merged_into IS NOT NULL AND k.state = 'published' AND k.merged_into IS NULL ORDER BY d.id`)).rows
    .map((m) => ({ from_id: m.from_id, from_key: String(m.from_id).toLowerCase(), to_id: m.to_id, to_key: String(m.to_id).toLowerCase() }));
  return finish(base, items, merged);
}

// ------------------------------------------------------------------ Law & Standards (intel_records)
export async function lawEligibility(db: Db, ctx: EligibilityContext): Promise<SeoDataset> {
  const base = { dataset: 'law-and-standards', rule: `published, not merged; verified (${VERIFIED_OUTCOMES.join(', ')}); title, country, kind, status and a source address; summary ≥ ${MIN.lawSummary} characters; not held by the source audit; not a duplicate`,
    path_template: '/intelligence-hub/record/{key}/', query_template: { path: '/intelligence-hub/record/', param: 'id' } };
  if (!(await datasetLive(db, 'law-and-standards'))) return { ...base, eligible: [], noindex: [], merged: [] };
  const held = new Set(ctx.lawAuditHolds.filter((h) => h.target_type === 'record').map((h) => `${normTitle(h.title)}|${h.country ?? ''}`));
  const rows = (await db.query<any>(`SELECT r.id, r.public_key, r.title, r.country, r.kind, r.status, r.summary, r.official_url, r.verification_outcome, r.published_at, r.verification_at,
      (SELECT count(*)::int FROM intel_evidence e WHERE e.record_id = r.id AND coalesce(trim(e.url), '') <> '') AS evidence_urls,
      (SELECT max(v.at) FROM intel_record_versions v WHERE v.record_id = r.id) AS changed_at
    FROM intel_records r WHERE r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL`)).rows;
  const items = rows.filter((r) => !held.has(`${normTitle(r.title)}|${r.country ?? ''}`)).map((r) => {
    const reasons: string[] = [];
    if (!VERIFIED_OUTCOMES.includes(r.verification_outcome ?? '')) reasons.push('not_verified');
    if (![r.title, r.country, r.kind, r.status].every(filled)) reasons.push('missing_required_fields');
    if (!filled(r.official_url) && !r.evidence_urls) reasons.push('no_source_url');
    if (len(r.summary) < MIN.lawSummary) reasons.push('short_summary');
    const lastmod = [r.changed_at, r.published_at, r.verification_at].filter(Boolean).map((d) => iso(d)!).sort().at(-1) ?? null;
    return { id: r.id, key: r.public_key ?? r.id, lastmod, reasons, _dup: `${normTitle(r.title)}|${r.country ?? ''}`, _order: order(r.published_at) };
  });
  const merged = (await db.query<any>(`SELECT d.id AS from_id, d.public_key AS from_key, k.id AS to_id, k.public_key AS to_key FROM intel_records d JOIN intel_records k ON k.id = d.merged_into
    WHERE d.merged_into IS NOT NULL AND k.state = 'published' AND k.deleted_at IS NULL AND k.merged_into IS NULL ORDER BY d.id`)).rows
    .map((m) => ({ from_id: m.from_id, from_key: m.from_key ?? m.from_id, to_id: m.to_id, to_key: m.to_key ?? m.to_id }));
  return finish(base, items, merged);
}

// ------------------------------------------------------------------ the six record observatories (obs_records)
export async function observatoryEligibility(db: Db, d: ObservatoryDef): Promise<SeoDataset> {
  const page = (await db.query<{ status: string; page_url: string | null }>(`SELECT status, page_url FROM ds_datasets WHERE id = $1`, [d.dataset])).rows[0];
  const root = page?.page_url ?? `/${d.slug}/`;
  const base = { dataset: d.dataset, rule: `published; title, country, date, summary ≥ ${MIN.observatorySummary} characters; at least one source; at least half of the record's public fields filled; not a duplicate`,
    path_template: `${root}record/{key}/`, query_template: { path: `${root}record/`, param: 'id' } };
  if (page?.status !== 'in_development') return { ...base, eligible: [], noindex: [], merged: [] };
  const fields = publicFields(d).filter((f) => f.table === 'specific' && f.kind !== 'entity');
  const dated = publicFields(d).some((f) => f.name === 'date_key');   // an observatory whose records have no public date of their own does not need one
  const rows = (await db.query<any>(`SELECT o.*, x.*, (SELECT count(*)::int FROM obs_sources s WHERE s.record_id = o.id AND coalesce(trim(s.url), '') <> '') AS source_urls
    FROM obs_records o JOIN ${d.recordType} x ON x.id = o.id WHERE o.state = 'published' AND o.dataset = $1`, [d.dataset])).rows;
  const items = rows.map((r) => {
    const reasons: string[] = [];
    if (![r.title, r.country, ...(dated ? [r.date_key] : [])].every(filled)) reasons.push('missing_required_fields');
    if (len(r.summary) < MIN.observatorySummary) reasons.push('short_summary');
    if (!r.source_urls) reasons.push('no_source_url');
    if (fields.length && fields.filter((f) => filled(r[f.name])).length / fields.length < MIN.observatoryFilledShare) reasons.push('mostly_empty_fields');
    const lastmod = [r.public_updated_at, r.published_at, r.first_published_at].filter(Boolean).map((x) => iso(x)!).sort().at(-1) ?? null;
    return { id: r.id, key: String(r.id).toLowerCase(), lastmod, reasons, _dup: `${normTitle(r.title)}|${r.country ?? ''}`, _order: order(r.first_published_at) };
  });
  return finish(base, items);
}

// ------------------------------------------------------------------ AI Governance Implementation Observatory
export async function governanceEligibility(db: Db): Promise<SeoDataset[]> {
  const ind = { dataset: 'governance-indicators', rule: `approved indicator with at least ${MIN.governanceIndicatorObservations} confirmed observation; never a score`,
    path_template: '/governance-implementation/indicator/{key}/', query_template: { path: '/governance-implementation/indicator/', param: 'id' } };
  const jur = { dataset: 'governance-jurisdictions', rule: `at least ${MIN.governanceJurisdictionObservations} confirmed observations; never a score`,
    path_template: '/governance-implementation/jurisdiction/{key}/', query_template: { path: '/governance-implementation/jurisdiction/', param: 'code' } };
  if (!(await datasetLive(db, 'governance-implementation'))) return [{ ...ind, eligible: [], noindex: [], merged: [] }, { ...jur, eligible: [], noindex: [], merged: [] }];
  const indicators = (await db.query<any>(`SELECT i.id, i.status, i.approved_at, (SELECT count(*)::int FROM gov_public_observations o WHERE o.indicator_id = i.id) AS n,
      (SELECT max(o.confirmed_at) FROM gov_public_observations o WHERE o.indicator_id = i.id) AS last FROM gov_indicators i`)).rows;
  const indItems = indicators.map((i) => ({ id: i.id, key: String(i.id).toLowerCase(), lastmod: iso(i.last ?? i.approved_at), _dup: '', _order: i.id,
    reasons: i.status !== 'approved' ? ['draft'] : i.n < MIN.governanceIndicatorObservations ? ['no_confirmed_observation'] : [] }));
  const jurisdictions = (await db.query<any>(`SELECT o.jurisdiction AS code, count(*)::int AS n, max(o.confirmed_at) AS last FROM gov_public_observations o GROUP BY 1`)).rows;
  const jurItems = jurisdictions.map((j) => ({ id: j.code, key: String(j.code).toLowerCase(), lastmod: iso(j.last), _dup: '', _order: j.code,
    reasons: j.n < MIN.governanceJurisdictionObservations ? ['few_observations'] : [] }));
  return [finish(ind, indItems), finish(jur, jurItems)];
}

// ------------------------------------------------------------------ Intelligence Hub institutions and sectors
export async function hubEntityEligibility(db: Db, ctx?: EligibilityContext): Promise<SeoDataset[]> {
  const LAW = `r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL`;
  const inst = { dataset: 'hub-institutions', rule: 'published, with a description (mandate) and at least one linked published record',
    path_template: '/intelligence-hub/institution/{key}/', query_template: { path: '/intelligence-hub/institution/', param: 'id' } };
  const sec = { dataset: 'hub-sectors', rule: `at least ${MIN.sectorRecords} published records`,
    path_template: '/intelligence-hub/sector/{key}/', query_template: { path: '/intelligence-hub/sector/', param: 'code' } };
  const live = await datasetLive(db, 'law-and-standards');
  if (!live) return [{ ...inst, eligible: [], noindex: [], merged: [] }, { ...sec, eligible: [], noindex: [], merged: [] }];
  const institutions = (await db.query<any>(`SELECT i.id, i.mandate, i.published_at, i.updated_at,
      (SELECT count(*)::int FROM intel_records r WHERE ${LAW} AND (r.institution_id = i.id OR r.id IN (SELECT x.record_id FROM intel_record_institutions x WHERE x.institution_id = i.id))) AS records
    FROM intel_institutions i WHERE i.state = 'published' AND i.deleted_at IS NULL`)).rows;
  const instItems = institutions.map((i) => ({ id: i.id, key: i.id, lastmod: iso(i.updated_at ?? i.published_at), _dup: '', _order: i.id,
    reasons: [...(!filled(i.mandate) ? ['no_description'] : []), ...(!i.records ? ['no_published_record'] : [])] }));
  // Hidden by the completeness rule (field-visibility.ts): no public sector page exists, so the manifest lists none.
  if (ctx?.hubSectorsShown && !(await ctx.hubSectorsShown(db))) return [finish(inst, instItems), { ...sec, rule: `${sec.rule}; none while the sectors field is hidden by the completeness rule`, eligible: [], noindex: [], merged: [] }];
  const sectors = (await db.query<any>(`SELECT s.code, (SELECT count(*)::int FROM intel_records r WHERE ${LAW} AND s.code = ANY(r.sectors)) AS n,
      (SELECT max(r.published_at) FROM intel_records r WHERE ${LAW} AND s.code = ANY(r.sectors)) AS last FROM intel_sectors s`)).rows.filter((s) => s.n > 0);
  const secItems = sectors.map((s) => ({ id: s.code, key: s.code, lastmod: iso(s.last), _dup: '', _order: s.code, reasons: s.n < MIN.sectorRecords ? ['few_records'] : [] }));
  return [finish(inst, instItems), finish(sec, secItems)];
}

// ------------------------------------------------------------------ Global Algorithm Register
const REGISTER_LIVE = `s.withdrawn_at IS NULL AND s.hidden_at IS NULL`;
export async function registerEligibility(db: Db): Promise<SeoDataset[]> {
  const countries = { dataset: 'register-countries', rule: 'Phase 1: register-country pages (aggregate and sourced): at least one listed system and its source register',
    path_template: '/intelligence-hub/algorithm-register/country/{key}/', query_template: { path: '/intelligence-hub/algorithm-register/country/', param: 'code' } };
  const systems = { dataset: 'register-systems', rule: 'Phase 1: individual systems are not indexed (they repeat official registers\' text under third-party licences); owner decision D8 for Phase 2',
    path_template: null, query_template: { path: '/intelligence-hub/algorithm-register/system/', param: 'id' }, eligible: [], noindex: [], merged: [] };
  if (!(await datasetLive(db, 'algorithm-register'))) return [{ ...countries, eligible: [], noindex: [], merged: [] }, systems];
  const rows = (await db.query<any>(`SELECT s.jurisdiction AS code, count(*)::int AS n, count(DISTINCT s.source_id)::int AS sources, max(s.updated_at) AS last
    FROM algo_systems s WHERE ${REGISTER_LIVE} AND s.jurisdiction IS NOT NULL GROUP BY 1`)).rows;
  const items = rows.map((r) => ({ id: r.code, key: String(r.code).toLowerCase(), lastmod: iso(r.last), _dup: '', _order: r.code, reasons: r.sources ? [] : ['no_source'] }));
  return [finish(countries, items), systems];
}

// ------------------------------------------------------------------ country profiles (200 pages)
/** ≥ 1 eligible Law & Standards record, or ≥ 3 eligible items across datasets (incidents, observatory records, listed
 *  Register systems, published developments and commitments). The others are built noindex,follow. */
export async function countryEligibility(db: Db, law: SeoDataset, incidents: SeoDataset, observatories: SeoDataset[]): Promise<SeoDataset> {
  const base = { dataset: 'countries', rule: `at least one eligible Law & Standards record, or at least ${MIN.countryItems} eligible items across the datasets`,
    path_template: '/intelligence-hub/countries/{key}/', query_template: null };
  const countries = (await db.query<{ code: string; slug: string }>(`SELECT code, slug FROM countries WHERE slug IS NOT NULL`)).rows;
  const tally = new Map<string, { law: number; items: number; last: string | null }>();
  const add = (code: string | null | undefined, kind: 'law' | 'items', at: string | null) => {
    if (!code) return;
    const t = tally.get(code) ?? { law: 0, items: 0, last: null };
    t[kind]++;
    if (at && (!t.last || at > t.last)) t.last = at;
    tally.set(code, t);
  };
  const countryOf = async (sql: string, ids: string[]) => (ids.length ? new Map((await db.query<{ id: string; country: string }>(sql, [ids])).rows.map((r) => [r.id, r.country])) : new Map<string, string>());
  const lawC = await countryOf(`SELECT id::text AS id, country FROM intel_records WHERE id::text = ANY($1::text[])`, law.eligible.map((i) => i.id));
  for (const i of law.eligible) add(lawC.get(i.id), 'law', i.lastmod);
  const incC = await countryOf(`SELECT id, country FROM im_cases WHERE id = ANY($1::text[])`, incidents.eligible.map((i) => i.id));
  for (const i of incidents.eligible) add(incC.get(i.id), 'items', i.lastmod);
  const obsIds = observatories.flatMap((d) => d.eligible);
  const obsC = await countryOf(`SELECT id, country FROM obs_records WHERE id = ANY($1::text[])`, obsIds.map((i) => i.id));
  for (const i of obsIds) add(obsC.get(i.id), 'items', i.lastmod);
  for (const r of (await db.query<any>(`SELECT s.jurisdiction AS code, max(s.updated_at) AS last, count(*)::int AS n FROM algo_systems s WHERE ${REGISTER_LIVE} GROUP BY 1`)).rows)
    for (let k = 0; k < Math.min(r.n, MIN.countryItems); k++) add(r.code, 'items', iso(r.last));
  for (const r of (await db.query<any>(`SELECT country, coalesce(published_at, created_at) AS at FROM intel_public_developments WHERE state = 'published'`)).rows) add(r.country, 'items', iso(r.at));
  for (const r of (await db.query<any>(`SELECT country, created_at AS at FROM intel_commitments WHERE state = 'published'`)).rows) add(r.country, 'items', iso(r.at));
  const items = countries.map((c) => {
    const t = tally.get(c.code);
    const ok = !!t && (t.law >= 1 || t.items >= MIN.countryItems);
    return { id: c.code, key: c.slug, lastmod: t?.last ?? null, _dup: '', _order: c.code, reasons: ok ? [] : ['few_records'] };
  });
  return finish(base, items);
}

// ------------------------------------------------------------------ News, research, Bias Registry
export async function newsEligibility(db: Db): Promise<SeoDataset & { sections: { code: string; articles: number; indexable: boolean }[]; regions: { code: string; articles: number; indexable: boolean }[] }> {
  const PUB = `s.status = 'published' AND s.slug IS NOT NULL`;   // = routes/news.ts PUBLISHED (test/seo.test.ts compares them)
  const rows = (await db.query<any>(`SELECT s.id, s.slug, s.published_at, s.public_updated_at FROM news_stories s WHERE ${PUB}`)).rows;
  const items = rows.map((s) => ({ id: s.slug, key: s.slug, lastmod: iso(s.public_updated_at ?? s.published_at), _dup: '', _order: s.slug, reasons: [] as string[] }));
  const sections = (await db.query<any>(`SELECT c.slug AS code, (SELECT count(*)::int FROM news_stories s WHERE ${PUB} AND s.category = c.slug) AS n FROM news_categories c WHERE c.active ORDER BY c.ord`)).rows;
  const regions = (await db.query<any>(`SELECT x AS code, count(*)::int AS n FROM news_stories s, unnest(s.regions) x WHERE ${PUB} GROUP BY 1 ORDER BY 1`)).rows;
  const ds = finish({ dataset: 'news', rule: 'published with a permanent slug; sections and regions are indexable from 3 articles', path_template: '/news/{key}/', query_template: { path: '/news/article/', param: 'slug' } }, items);
  const out = (r: any) => ({ code: r.code, articles: r.n, indexable: r.n >= MIN.newsSectionArticles });
  return { ...ds, sections: sections.map(out), regions: regions.map(out) };
}

/** = routes/research.ts LIBRARY (test/seo.test.ts compares the two sets). */
export const RESEARCH_LIBRARY = `o.published_at IS NOT NULL AND o.slug IS NOT NULL AND o.status IN ('published','completed') AND o.classification = 'public'`;
export async function researchEligibility(db: Db): Promise<SeoDataset> {
  const rows = (await db.query<any>(`SELECT o.slug, o.abstract, o.summary, o.published_at, o.updated_at FROM research_outputs o WHERE ${RESEARCH_LIBRARY}`)).rows;
  const items = rows.map((o) => ({ id: o.slug, key: o.slug, lastmod: iso(o.updated_at ?? o.published_at), _dup: '', _order: o.slug,
    reasons: Math.max(len(o.abstract), len(o.summary)) < MIN.researchAbstract ? ['short_abstract'] : [] }));
  return finish({ dataset: 'research', rule: `library rule (admin-published, Public, published or completed) and an abstract or summary ≥ ${MIN.researchAbstract} characters`,
    path_template: '/research/output/{key}/', query_template: { path: '/research/output/', param: 'slug' } }, items);
}

/** Never. Only the aggregate pages of the Bias Registry are pages of the site; no report is ever listed here. */
export const BIAS_REGISTRY: SeoDataset = { dataset: 'bias-registry', rule: 'never: individual reports are never pages; only the aggregate pages, once REGISTRY_PUBLIC_MIN is reached',
  path_template: null, query_template: null, eligible: [], noindex: [], merged: [] };

// ------------------------------------------------------------------ the manifest
export interface SeoManifest {
  version: 1; hash: string; generated_at: string;
  datasets: Record<string, SeoDataset>;
  /** Public keys changed by hand (seo_redirects): old key → new key, one hop. */
  redirects: { dataset: string; from_key: string; to_key: string }[];
  news: { sections: { code: string; articles: number; indexable: boolean }[]; regions: { code: string; articles: number; indexable: boolean }[] };
}

export async function buildManifest(db: Db, ctx: EligibilityContext): Promise<SeoManifest> {
  const incidents = await incidentEligibility(db, ctx);
  const law = await lawEligibility(db, ctx);
  const observatories: SeoDataset[] = [];
  for (const d of OBSERVATORY_DEFS) observatories.push(await observatoryEligibility(db, d));
  const governance = await governanceEligibility(db);
  const hub = await hubEntityEligibility(db, ctx);
  const register = await registerEligibility(db);
  const countries = await countryEligibility(db, law, incidents, observatories);
  const { sections, regions, ...news } = await newsEligibility(db);
  const research = await researchEligibility(db);
  const all = [incidents, law, ...observatories, ...governance, ...hub, ...register, countries, news, research, BIAS_REGISTRY];
  const datasets = Object.fromEntries(all.map((d) => [d.dataset, d]));
  const redirects = (await db.query<any>(`SELECT dataset, from_key, to_key FROM seo_redirects ORDER BY dataset, from_key`)).rows;
  const hash = 'sha256:' + crypto.createHash('sha256').update(JSON.stringify({ all, redirects, sections, regions })).digest('hex');
  return { version: 1, hash, generated_at: new Date().toISOString(), datasets, redirects, news: { sections, regions } };
}

/** The manifest's hash alone (the rebuild throttle compares it with the hash of the last rebuild). */
export async function manifestHash(db: Db, ctx: EligibilityContext) { return (await buildManifest(db, ctx)).hash; }
