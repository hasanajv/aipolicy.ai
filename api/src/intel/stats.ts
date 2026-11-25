// Analytics computed from the database on every request (cached briefly by the API). Nothing here is hard-coded and
// nothing counts unpublished material. Every rule is written out in METHODOLOGY, which the public methodology page shows.
import type { Db } from '../db.js';
import { GROUPS, THEMES, SECTORS, DIMENSIONS } from './taxonomy.js';
import { computeVisibility } from '../modules/publishing/field-visibility.js';
import { LAW_RECORD_FIELDS } from './public-fields.js';
import { PUB, PRE, APPLIES, ADOPTED_ONLY, LAW_IN_FORCE, DRAFT, POLICY, legalStage, earliestYear, eventWithin, sqlIn as q } from './classify.js';

const ADOPTED = [...ADOPTED_ONLY, ...APPLIES];
/** Institution types the indicator "dedicated AI supervisory institution" counts. */
const SUPERVISORY_TYPES = ['ai_regulator', 'national_ai_office'];

/** The SQL behind each indicator: one place, also quoted on the methodology page. */
const INDICATORS: Record<string, { label: string; rule: string; sql: string }> = {
  ai_law: { label: 'Dedicated AI legislation', rule: 'A published legal record that is AI-specific, is a law, regulation, decree or executive order, and is at least adopted (adopted, published, in force, partially or fully applicable, amended).',
    sql: `r.kind = 'legal' AND r.ai_relation = 'ai_specific' AND r.subtype IN ('law','regulation','decree','executive_order') AND r.status IN (${q(ADOPTED)})` },
  strategy: { label: 'National AI strategy', rule: 'A published policy record of type national AI strategy or national AI action plan that is adopted, being implemented or completed.',
    sql: `r.kind = 'policy' AND r.subtype IN ('national_ai_strategy','action_plan') AND r.status IN ('adopted','being_implemented','completed')` },
  framework: { label: 'AI-specific regulatory framework', rule: 'An adopted AI-specific legal record of any type, or an AI-specific binding regulatory decision, guidance or code of practice issued by a public body.',
    sql: `r.kind = 'legal' AND r.ai_relation = 'ai_specific' AND (r.status IN (${q(ADOPTED)}) OR r.subtype IN ('guidance','code_of_practice','binding_decision'))` },
  proposals: { label: 'Active AI legislative proposals', rule: 'A published AI-specific legal record whose status is announced, under consultation, drafted, introduced or under legislative review.',
    sql: `r.kind = 'legal' AND r.ai_relation = 'ai_specific' AND r.status IN (${q(PRE)})` },
  guidelines: { label: 'Published AI governance guidelines', rule: 'A published record of type governance guidelines, responsible AI framework, regulatory guidance or code of practice that is AI-specific.',
    sql: `r.ai_relation = 'ai_specific' AND r.subtype IN ('guideline','responsible_ai_framework','guidance','code_of_practice')` },
  sandbox: { label: 'AI regulatory sandbox', rule: 'A published record with the sandbox flag set to yes, or tagged with the theme "regulatory sandboxes", or an implementation update of type sandbox.',
    sql: `(r.f_sandbox = 'yes' OR 'sandbox' = ANY(r.themes) OR EXISTS (SELECT 1 FROM intel_implementation i WHERE i.record_id = r.id AND i.kind = 'sandbox' AND i.state = 'published'))` },
  enforcement: { label: 'Implementing or enforcing AI legislation', rule: 'An AI-specific legal record that is in force, partially or fully applicable or amended; or a published enforcement action or court decision on AI.',
    sql: `((r.kind = 'legal' AND r.ai_relation = 'ai_specific' AND r.status IN (${q(APPLIES)})) OR r.kind IN ('enforcement','court'))` },
};
const INSTITUTION_RULE = 'A published institution record of type AI regulatory authority or national AI office.';

export const STAGES: Record<string, { label: string; rule: string; order: number }> = {
  no_verified_information: { order: 0, label: 'No verified information yet', rule: 'Nothing about this country has been verified and published yet. This is not a finding that it has no AI governance.' },
  strategy_or_guidance: { order: 1, label: 'Strategy, guidance or debate', rule: 'Published records exist, but no AI-specific legislation (adopted or proposed).' },
  legislation_in_preparation: { order: 2, label: 'AI legislation in preparation', rule: 'At least one active AI-specific legislative proposal; no adopted AI-specific law.' },
  ai_law_adopted: { order: 3, label: 'AI law adopted, not yet applicable', rule: 'An AI-specific law or regulation is adopted or published but not yet in force or applicable.' },
  ai_law_applicable: { order: 4, label: 'AI law in force or applicable', rule: 'An AI-specific law or regulation is in force, partially or fully applicable, or amended.' },
};
const STAGE_NOTE = 'Stages describe where a country\'s formal AI-specific legislation stands. They are not a ranking and not a judgement of quality: a country may govern AI well through other laws, institutions or courts. EU member states are shown with the EU\'s own stage as "EU law applies", separately from national legislation.';

const COVERAGE_RULE = { sources: 'Official sources monitored: 0 → 0, 1 → 10, 2 → 20, 3 or more → 30 points.', activity: 'Documents retrieved in the last 90 days: 2 points each, up to 20.', verified: 'Verified, published records: 6 points each, up to 30.', recency: 'Last verification within 30 days → 20, within 90 → 12, within a year → 6, older or never → 0.', note: 'Coverage measures how well we research a country, never how much regulation it has. A low score means "we know less", not "it does less".' };

async function rowsBy(db: Db, sql: string): Promise<Map<string, number>> {
  const rows = (await db.query<{ country: string; n: number }>(`SELECT r.country, count(*)::int AS n FROM intel_records r WHERE ${PUB} AND r.country IS NOT NULL AND ${sql} GROUP BY r.country`)).rows;
  return new Map(rows.map((r) => [r.country, r.n]));
}

/** Per-country features used by the map, the dashboard and comparisons. */
export async function countryFeatures(db: Db) {
  const countries = (await db.query<{ code: string; name: string; slug: string; region: string; subregion: string; kind: string; priority: number }>(`SELECT code, name, slug, region, subregion, kind, priority FROM countries ORDER BY name`)).rows;
  const ind: Record<string, Map<string, number>> = {};
  for (const [k, v] of Object.entries(INDICATORS)) ind[k] = await rowsBy(db, v.sql);
  const anyLegalPre = await rowsBy(db, `r.kind = 'legal' AND r.ai_relation = 'ai_specific' AND r.status IN (${q(PRE)})`);
  const lawApplies = await rowsBy(db, `r.kind = 'legal' AND r.ai_relation = 'ai_specific' AND r.subtype IN ('law','regulation','decree','executive_order') AND r.status IN (${q(APPLIES)})`);
  const provisions = await rowsBy(db, `r.kind = 'legal' AND r.ai_relation = 'ai_provisions' AND r.status IN (${q(ADOPTED)})`);
  const total = await rowsBy(db, 'true');
  const instRows = (await db.query<{ country: string; n: number; supervisory: number }>(`SELECT country, count(*)::int AS n, count(*) FILTER (WHERE type IN (${q(SUPERVISORY_TYPES)}))::int AS supervisory
    FROM intel_institutions WHERE state = 'published' AND deleted_at IS NULL GROUP BY country`)).rows;
  const institutions = new Map(instRows.map((r) => [r.country, r.n])), inst = new Map(instRows.map((r) => [r.country, r.supervisory]));
  const recent = new Map((await db.query<{ country: string; n: number }>(`SELECT d.country, count(*)::int AS n FROM intel_public_developments d WHERE d.country IS NOT NULL AND ${eventWithin(90)} GROUP BY d.country`)).rows.map((r) => [r.country, r.n]));
  const updated = new Map((await db.query<{ country: string; at: string }>(`SELECT r.country, max(greatest(r.updated_at, coalesce(r.last_verified_at, r.updated_at))) AS at FROM intel_records r WHERE ${PUB} AND r.country IS NOT NULL GROUP BY r.country`)).rows.map((r) => [r.country, new Date(r.at).toISOString()]));
  const findings = (await db.query<{ country: string; dimension: string; finding: string }>(`SELECT country, dimension, finding FROM intel_findings`)).rows;
  const groups = (await db.query<{ group_code: string; country: string }>(`SELECT group_code, country FROM intel_group_members`)).rows;
  const eu = groups.filter((g) => g.group_code === 'eu').map((g) => g.country);
  const stageOf = (c: string) => {
    if (lawApplies.get(c)) return 'ai_law_applicable';
    if (ind.ai_law!.get(c)) return 'ai_law_adopted';
    if (anyLegalPre.get(c)) return 'legislation_in_preparation';
    if (total.get(c) || institutions.get(c)) return 'strategy_or_guidance';   // any published record or institution: the page shows it
    return 'no_verified_information';
  };
  const euStage = stageOf('EU');
  return countries.map((c) => {
    const f: Record<string, any> = {
      code: c.code, name: c.name, slug: c.slug, region: c.region, subregion: c.subregion, kind: c.kind, priority: c.priority,
      records: total.get(c.code) ?? 0, stage: stageOf(c.code), institution: inst.get(c.code) ?? 0, institutions: institutions.get(c.code) ?? 0, recent: recent.get(c.code) ?? 0, ai_provisions: provisions.get(c.code) ?? 0,
      updated_at: updated.get(c.code) ?? null, groups: groups.filter((g) => g.country === c.code).map((g) => g.group_code),
      eu_law: eu.includes(c.code) && ['ai_law_adopted', 'ai_law_applicable'].includes(euStage) ? euStage : null,
      findings: Object.fromEntries(findings.filter((x) => x.country === c.code).map((x) => [x.dimension, x.finding])),
    };
    for (const k of Object.keys(INDICATORS)) f[k] = ind[k]!.get(c.code) ?? 0;
    return f;
  });
}

/** "Dedicated AI supervisory institution" is counted from the institution type. While no published institution carries
 *  one of the types it counts, a zero would only say that the types have not been coded: the figure is left out. */
const supervisoryCoded = (feats: Record<string, any>[]) => feats.some((f) => f.institution > 0);

export async function overview(db: Db) {
  const feats = await countryFeatures(db);
  const states = feats.filter((f) => f.kind === 'country');
  const count = (k: string) => states.filter((f) => f[k] > 0).length;
  const devs = async (days: number) => (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_public_developments d WHERE ${eventWithin(days)}`)).rows[0]!.n;
  const coded = supervisoryCoded(feats);
  const totals = (await db.query<any>(`SELECT (SELECT count(*)::int FROM intel_records r WHERE ${PUB}) AS records, (SELECT count(*)::int FROM intel_institutions WHERE state = 'published' AND deleted_at IS NULL) AS institutions,
      (SELECT count(*)::int FROM intel_public_developments) AS developments, (SELECT count(*)::int FROM news_sources WHERE hub AND active AND deleted_at IS NULL) AS sources,
      (SELECT max(last_success_at) FROM news_sources WHERE hub) AS last_crawl, (SELECT max(coalesce(last_verified_at, updated_at)) FROM intel_records r WHERE ${PUB}) AS last_verified`)).rows[0];
  return {
    indicators: {
      countries: { value: states.length, label: 'Countries in the database' },
      with_information: { value: states.filter((f) => f.records > 0 || f.institutions > 0).length, label: 'Countries with verified information' },
      ai_law: { value: count('ai_law'), label: INDICATORS.ai_law!.label }, strategy: { value: count('strategy'), label: INDICATORS.strategy!.label },
      framework: { value: count('framework'), label: INDICATORS.framework!.label }, proposals: { value: count('proposals'), label: INDICATORS.proposals!.label },
      guidelines: { value: count('guidelines'), label: INDICATORS.guidelines!.label }, sandbox: { value: count('sandbox'), label: INDICATORS.sandbox!.label },
      ...(coded ? { institution: { value: states.filter((f) => f.institution > 0).length, label: 'Dedicated AI supervisory institution' } } : {}), enforcement: { value: count('enforcement'), label: INDICATORS.enforcement!.label },
      eu_law: { value: states.filter((f) => f.eu_law).length, label: 'Countries where EU AI law applies directly' },
    },
    developments: { d7: await devs(7), d30: await devs(30), d90: await devs(90) },
    totals: { ...totals, last_crawl: totals.last_crawl ? new Date(totals.last_crawl).toISOString() : null, last_verified: totals.last_verified ? new Date(totals.last_verified).toISOString() : null },
    stages: Object.entries(STAGES).map(([k, v]) => ({ code: k, label: v.label, count: states.filter((f) => f.stage === k).length })),
    recentlyUpdated: feats.filter((f) => f.updated_at).sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 8).map((f) => ({ code: f.code, name: f.name, slug: f.slug, updated_at: f.updated_at, stage: f.stage })),
    map: feats.map(({ code, name, slug, stage, ai_law, strategy, framework, proposals, sandbox, institution, enforcement, recent, records, eu_law, groups }) => ({ code, name, slug, stage, ai_law, strategy, framework, proposals, sandbox, ...(coded ? { institution } : {}), enforcement, recent, records, eu_law, groups })),
  };
}

export async function coverage(db: Db) {
  const rows = (await db.query<any>(`SELECT c.code, c.name, c.slug, c.region, c.priority, c.research_note,
      (SELECT count(DISTINCT s.id)::int FROM news_sources s LEFT JOIN intel_source_countries sc ON sc.source_id = s.id WHERE s.hub AND s.active AND s.deleted_at IS NULL AND (s.country = c.code OR sc.country = c.code)) AS sources,
      (SELECT count(DISTINCT s.id)::int FROM news_sources s LEFT JOIN intel_source_countries sc ON sc.source_id = s.id WHERE s.hub AND s.active AND s.deleted_at IS NULL AND (s.country = c.code OR sc.country = c.code) AND coalesce(s.grade, CASE WHEN s.category IN ('government','regulator','parliament','court') THEN 'A' END) = 'A') AS official,
      (SELECT count(*)::int FROM intel_documents d WHERE d.country = c.code AND d.first_seen_at > now() - interval '90 days' AND d.state NOT IN ('failed')) AS docs90,
      (SELECT count(*)::int FROM intel_documents d WHERE d.country = c.code) AS documents,
      (SELECT count(*)::int FROM intel_records r WHERE r.country = c.code AND ${PUB}) AS verified,
      (SELECT count(*)::int FROM intel_records r WHERE r.country = c.code AND ${PUB} AND r.kind = 'legal') AS legal,
      (SELECT count(*)::int FROM intel_records r WHERE r.country = c.code AND ${PUB} AND ${POLICY}) AS policies,
      (SELECT count(*)::int FROM intel_institutions i WHERE i.country = c.code AND i.state = 'published' AND i.deleted_at IS NULL) AS institutions,
      (SELECT count(*)::int FROM intel_proposals p WHERE p.country = c.code AND p.status = 'pending') AS pending,
      (SELECT max(d.fetched_at) FROM intel_documents d WHERE d.country = c.code) AS last_document,
      (SELECT max(r.last_verified_at) FROM intel_records r WHERE r.country = c.code AND ${PUB}) AS last_verified
    FROM countries c ORDER BY c.priority, c.name`)).rows;
  return rows.map((r) => {
    const days = r.last_verified ? (Date.now() - new Date(r.last_verified).getTime()) / 86_400_000 : Infinity;
    const parts = { sources: Math.min(30, r.official * 10), activity: Math.min(20, r.docs90 * 2), verified: Math.min(30, r.verified * 6), recency: days <= 30 ? 20 : days <= 90 ? 12 : days <= 365 ? 6 : 0 };
    const gaps = [r.official === 0 && 'No official source monitored', r.verified === 0 && 'No verified record', r.institutions === 0 && 'No institution recorded', days > 180 && r.verified > 0 && 'Not re-verified for 6 months'].filter(Boolean);
    return { ...r, last_document: r.last_document ? new Date(r.last_document).toISOString() : null, last_verified: r.last_verified ? new Date(r.last_verified).toISOString() : null,
      score: parts.sources + parts.activity + parts.verified + parts.recency, parts, gaps };
  });
}

export async function snapshotCoverage(db: Db) {
  const rows = await coverage(db);
  for (const r of rows) await db.query(`INSERT INTO intel_coverage (country, day, sources, official_sources, documents_90d, records, verified, pending, last_document, last_verified, score, parts)
    VALUES ($1, current_date, $2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb) ON CONFLICT (country, day) DO UPDATE SET sources = EXCLUDED.sources, official_sources = EXCLUDED.official_sources, documents_90d = EXCLUDED.documents_90d,
      records = EXCLUDED.records, verified = EXCLUDED.verified, pending = EXCLUDED.pending, last_document = EXCLUDED.last_document, last_verified = EXCLUDED.last_verified, score = EXCLUDED.score, parts = EXCLUDED.parts`,
    [r.code, r.sources, r.official, r.docs90, r.documents, r.verified, r.pending, r.last_document, r.last_verified, r.score, JSON.stringify(r.parts)]);
  return { countries: rows.length };
}

// ---------------------------------------------------------------- comparison
const TRI = ['f_risk_based', 'f_transparency', 'f_human_oversight', 'f_data_governance', 'f_accountability', 'f_rights', 'f_penalties', 'f_public_sector', 'f_sandbox'] as const;
const COMPARE_DIMENSIONS: Record<string, string> = {
  ai_law: 'AI-specific legislation', model: 'Regulatory model', strategy: 'National AI strategy', institutions: 'Institutional architecture', stage: 'Development stage of AI legislation',
  implementation: 'Implementation progress', enforcement: 'Enforcement', f_rights: 'Fundamental rights protections', f_transparency: 'Transparency requirements', f_human_oversight: 'Human oversight',
  f_risk_based: 'Risk-based regulation', f_public_sector: 'Public-sector AI governance', f_sandbox: 'Regulatory sandbox', f_penalties: 'Penalties', commitments: 'International commitments', sectors: 'Sectoral approaches',
};
export async function compareCountries(db: Db, codes: string[]) {
  const feats = new Map((await countryFeatures(db)).map((f) => [f.code, f]));
  const out = [];
  for (const code of codes) {
    const f = feats.get(code);
    if (!f) continue;
    const own = [code, ...(f.groups.includes('eu') ? ['EU'] : [])];
    const recs = (await db.query<any>(`SELECT r.id, r.country, r.kind, r.subtype, r.title, r.status, r.ai_relation, ${TRI.join(', ')}, r.sectors, r.adopted_on, r.in_force_on, r.applicable_on
      FROM intel_records r WHERE ${PUB} AND r.country = ANY($1::text[])`, [own])).rows;
    const legal = recs.filter((r) => r.kind === 'legal' && ['law', 'regulation', 'decree', 'executive_order', 'provision', 'amendment', 'binding_decision', 'ministerial_regulation'].includes(r.subtype));
    const flag = (k: string) => {
      const yes = legal.filter((r) => r[k] === 'yes'), no = legal.filter((r) => r[k] === 'no');
      return { value: yes.length ? 'yes' : no.length ? 'no' : 'unknown', records: (yes.length ? yes : no).map((r) => ({ id: r.id, title: r.title, country: r.country })) };
    };
    const model = recs.some((r) => r.kind === 'legal' && r.ai_relation === 'ai_specific' && ['law', 'regulation'].includes(r.subtype) && r.country === code) ? 'Horizontal AI law'
      : recs.some((r) => r.kind === 'legal' && r.ai_relation === 'ai_provisions' && r.country === code) ? 'AI provisions in existing laws'
      : recs.some((r) => ['guidance', 'code_of_practice', 'guideline', 'responsible_ai_framework'].includes(r.subtype) && r.country === code) ? 'Guidance-led'
      : f.eu_law ? 'EU AI law applies' : recs.length ? 'Policy and strategy only' : 'No verified information';
    const institutions = (await db.query<any>(`SELECT id, name, type FROM intel_institutions WHERE country = $1 AND state = 'published' AND deleted_at IS NULL`, [code])).rows;
    const impl = (await db.query<{ kind: string; n: number }>(`SELECT i.kind, count(*)::int AS n FROM intel_implementation i JOIN intel_records r ON r.id = i.record_id WHERE i.state = 'published' AND r.country = ANY($1::text[]) GROUP BY i.kind`, [own])).rows;
    const ms = (await db.query<{ status: string; n: number }>(`SELECT m.status, count(*)::int AS n FROM intel_milestones m WHERE m.state = 'published' AND m.country = ANY($1::text[]) GROUP BY m.status`, [own])).rows;
    const commitments = (await db.query<any>(`SELECT framework, role, status FROM intel_commitments WHERE country = $1 AND state = 'published' ORDER BY framework`, [code])).rows;
    const dims: Record<string, any> = {
      ai_law: { value: f.ai_law ? 'yes' : f.eu_law ? 'eu' : f.findings.ai_law ?? (f.records ? 'none_recorded' : 'no_information'), records: recs.filter((r) => r.kind === 'legal' && r.ai_relation === 'ai_specific' && ['law', 'regulation', 'decree', 'executive_order'].includes(r.subtype)).map((r) => ({ id: r.id, title: r.title, country: r.country, status: r.status })) },
      model: { value: model }, strategy: { value: f.strategy ? 'yes' : f.findings.strategy ?? (f.records ? 'none_recorded' : 'no_information'), records: recs.filter((r) => r.kind === 'policy' && ['national_ai_strategy', 'action_plan'].includes(r.subtype) && r.country === code).map((r) => ({ id: r.id, title: r.title, status: r.status })) },
      institutions: { value: institutions.length, items: institutions }, stage: { value: f.stage, eu: f.eu_law },
      implementation: { value: impl.reduce((a, x) => a + x.n, 0), byKind: impl, milestones: ms }, enforcement: { value: f.enforcement },
      commitments: { value: commitments.length, items: commitments }, sectors: { value: [...new Set(recs.flatMap((r) => r.sectors))] },
    };
    for (const k of TRI) dims[k] = flag(k);
    out.push({ code, name: f.name, slug: f.slug, region: f.region, groups: f.groups, records: f.records, dims });
  }
  // The completeness rule (intel/public-fields.ts): a dimension read from a field the public does not see (the nine
  // framework flags while they are "unknown", sectors) is left out of the comparison.
  const v = await computeVisibility(db, LAW_RECORD_FIELDS);
  const hiddenDims = Object.keys(COMPARE_DIMENSIONS).filter((k) => (k.startsWith('f_') || k === 'sectors') && !v.shows(k));
  for (const c of out) for (const k of hiddenDims) delete (c.dims as Record<string, unknown>)[k];
  return { dimensions: Object.fromEntries(Object.entries(COMPARE_DIMENSIONS).filter(([k]) => !hiddenDims.includes(k))), countries: out };
}

/** What the comparison page leads with: counts and named instruments per jurisdiction, from its OWN published records
 *  (EU regulations are recorded under the European Union; member states carry `eu_member`). Counts only: no score. */
export const COMPARE_PROFILE_DEFINITIONS: Record<string, string> = {
  laws_in_force: 'Published legal records of the jurisdiction (laws, regulations, decrees, orders, binding decisions) whose recorded status is in force, partially or fully applicable, or amended. Drafts, bills, guidance and standards are not counted.',
  drafts: 'Published legal records whose recorded status is announced, under consultation, drafted, introduced or under legislative review. A draft is never counted or shown as law.',
  policies: 'Published policy records: national AI strategies, action plans and other policy documents, at any recorded status.',
  institutions: 'Published institution records for the jurisdiction.',
  verified: 'Published records whose latest verification decision is "verified against a primary source", out of all published records of the jurisdiction. This describes our verification work, not the jurisdiction.',
  ai_law: 'AI-specific laws, regulations, decrees and executive orders in the published records, each with its recorded status. The date shown is the recorded entry into force; where none is recorded, the adoption date is shown and labelled.',
  strategy: 'National AI strategies and action plans in the published records, each with its recorded status.',
  lead_institutions: 'Published institution records for the jurisdiction, those with the most linked instruments first. Type is shown when it is recorded as something other than "other".',
  pipeline: 'All published legal records of the jurisdiction, counted by where they stand: proposed or in drafting, adopted but not yet in force, in force, ended. Counts, not a ranking.',
  themes: 'Policy themes tagged on the published records of the jurisdiction. "Only here" marks a theme that no other selected jurisdiction covers in its published records.',
  latest: 'The most recent published development recorded for the jurisdiction: the date of the event where it is recorded, otherwise the date it was recorded.',
};
export async function compareProfiles(db: Db, codes: string[]) {
  const out: Record<string, any> = {};
  if (!codes.length) return out;
  const counts = new Map((await db.query<any>(`SELECT r.country, count(*)::int AS records,
      count(*) FILTER (WHERE ${LAW_IN_FORCE})::int AS laws_in_force,
      count(*) FILTER (WHERE ${DRAFT})::int AS drafts,
      count(*) FILTER (WHERE ${POLICY})::int AS policies,
      count(*) FILTER (WHERE r.verification_outcome = 'verified_primary')::int AS verified
    FROM intel_records r WHERE ${PUB} AND r.country = ANY($1::text[]) GROUP BY 1`, [codes])).rows.map((r) => [r.country, r]));
  const recs = (await db.query<any>(`SELECT r.id, r.country, r.kind, r.subtype, r.title, r.status, r.ai_relation, r.themes, r.adopted_on, r.in_force_on, r.verification_outcome
    FROM intel_records r WHERE ${PUB} AND r.country = ANY($1::text[]) ORDER BY coalesce(r.in_force_on, r.adopted_on) DESC NULLS LAST, r.title`, [codes])).rows;
  const insts = (await db.query<any>(`SELECT i.id, i.country, i.name, i.type,
      (SELECT count(*)::int FROM intel_records r WHERE ${PUB} AND (r.institution_id = i.id OR EXISTS (SELECT 1 FROM intel_record_institutions x WHERE x.record_id = r.id AND x.institution_id = i.id))) AS records
    FROM intel_institutions i WHERE i.country = ANY($1::text[]) AND i.state = 'published' AND i.deleted_at IS NULL ORDER BY records DESC, i.name`, [codes])).rows;
  const devs = (await db.query<any>(`SELECT DISTINCT ON (d.country) d.country, d.headline, d.event_on, d.published_on, d.record_id, d.source_url
    FROM intel_public_developments d WHERE d.country = ANY($1::text[]) ORDER BY d.country, coalesce(d.event_on, d.published_on) DESC NULLS LAST, d.created_at DESC`, [codes])).rows;
  const eu = new Set((await db.query<{ country: string }>(`SELECT country FROM intel_group_members WHERE group_code = 'eu' AND country = ANY($1::text[])`, [codes])).rows.map((r) => r.country));
  for (const code of codes) {
    const mine = recs.filter((r) => r.country === code), k = counts.get(code);
    const legal = mine.filter((r) => r.kind === 'legal');
    const pipeline = { pre: 0, adopted: 0, applies: 0, ended: 0, not_recorded: 0 } as Record<string, number>;
    for (const r of legal) pipeline[legalStage(r.status)]! += 1;
    const laws = mine.filter((r) => r.kind === 'legal' && r.ai_relation === 'ai_specific' && ['law', 'regulation', 'decree', 'executive_order'].includes(r.subtype));
    const has = (g: string) => laws.some((r) => legalStage(r.status) === g);
    const strategies = mine.filter((r) => r.kind === 'policy' && ['national_ai_strategy', 'action_plan'].includes(r.subtype));
    const dev = devs.find((d) => d.country === code);
    const myInst = insts.filter((i) => i.country === code);
    out[code] = {
      eu_member: eu.has(code),
      counts: { records: k?.records ?? 0, laws_in_force: k?.laws_in_force ?? 0, drafts: k?.drafts ?? 0, policies: k?.policies ?? 0, institutions: myInst.length, verified: k?.verified ?? 0 },
      // The furthest stage any AI-specific law of the jurisdiction has reached; an ended or proposed instrument is never called law in force.
      ai_law: { value: has('applies') ? 'in_force' : has('adopted') ? 'adopted' : has('pre') ? 'proposed' : laws.length ? 'ended' : mine.length ? 'none' : 'no_records',
        records: laws.slice(0, 5).map((r) => ({ id: r.id, title: r.title, status: r.status, stage: legalStage(r.status), in_force_on: r.in_force_on ?? null, adopted_on: r.adopted_on ?? null })), total: laws.length },
      strategy: { value: strategies.some((r) => ['adopted', 'being_implemented', 'completed'].includes(r.status)) ? 'adopted' : strategies.some((r) => ['announced', 'in_preparation', 'under_consultation'].includes(r.status)) ? 'in_preparation' : strategies.length ? 'ended' : mine.length ? 'none' : 'no_records',
        records: strategies.slice(0, 4).map((r) => ({ id: r.id, title: r.title, status: r.status })), total: strategies.length },
      lead_institutions: { items: myInst.slice(0, 4).map((i) => ({ id: i.id, name: i.name, type: i.type, records: i.records })), total: myInst.length },
      pipeline: { ...pipeline, total: legal.length },
      themes: [...new Set(mine.flatMap((r) => r.themes ?? []))].sort(),
      latest: dev ? { date: dev.event_on ?? dev.published_on ?? null, date_is_event: !!dev.event_on, headline: dev.headline, record_id: dev.record_id ?? null } : null,
    };
  }
  return out;
}

export async function compareRegions(db: Db, groupCodes: string[]) {
  const feats = await countryFeatures(db);
  const out = [];
  for (const g of groupCodes) {
    const def = GROUPS.find((x) => x.code === g);
    if (!def) continue;
    const members = feats.filter((f) => f.groups.includes(g));
    const share = (fn: (f: any) => boolean) => ({ n: members.filter(fn).length, of: members.length });
    out.push({ code: g, name: def.name, definition: def.definition, members: members.length,
      withInformation: share((f) => f.records > 0 || f.institutions > 0), ai_law: share((f) => f.ai_law > 0), eu_law: share((f) => !!f.eu_law), strategy: share((f) => f.strategy > 0),
      proposals: share((f) => f.proposals > 0), ...(supervisoryCoded(feats) ? { institution: share((f) => f.institution > 0) } : {}), sandbox: share((f) => f.sandbox > 0), enforcement: share((f) => f.enforcement > 0),
      stages: Object.keys(STAGES).map((s) => ({ stage: s, n: members.filter((f) => f.stage === s).length })) });
  }
  return { regions: out, note: 'Shares count member countries with at least one verified, published record meeting the indicator rule. Countries without verified information are counted in the denominator and shown separately.' };
}

// ---------------------------------------------------------------- convergence and divergence (analysis, labelled as such)
export async function convergence(db: Db) {
  const rows = (await db.query<any>(`SELECT r.country, r.kind, r.subtype, r.ai_relation, r.themes, ${TRI.join(', ')} FROM intel_records r WHERE ${PUB} AND r.country IS NOT NULL AND r.kind IN ('legal','policy')`)).rows;
  const vec = new Map<string, Set<string>>();
  for (const r of rows) {
    const s = vec.get(r.country) ?? vec.set(r.country, new Set()).get(r.country)!;
    s.add(`${r.kind}:${r.ai_relation}`); for (const t of r.themes) s.add(`theme:${t}`);
    for (const k of TRI) if (r[k] === 'yes') s.add(k);
  }
  const codes = [...vec.keys()].filter((c) => vec.get(c)!.size >= 3);
  const sim = (a: Set<string>, b: Set<string>) => { let i = 0; for (const x of a) if (b.has(x)) i++; return i / (a.size + b.size - i || 1); };
  const pairs: { a: string; b: string; s: number; shared: string[]; onlyA: string[]; onlyB: string[] }[] = [];
  for (let i = 0; i < codes.length; i++) for (let j = i + 1; j < codes.length; j++) {
    const A = vec.get(codes[i]!)!, B = vec.get(codes[j]!)!;
    pairs.push({ a: codes[i]!, b: codes[j]!, s: Math.round(sim(A, B) * 100) / 100, shared: [...A].filter((x) => B.has(x)), onlyA: [...A].filter((x) => !B.has(x)), onlyB: [...B].filter((x) => !A.has(x)) });
  }
  // Single-linkage clusters at similarity ≥ 0.6.
  const parent = new Map(codes.map((c) => [c, c]));
  const find = (c: string): string => (parent.get(c) === c ? c : find(parent.get(c)!));
  for (const p of pairs) if (p.s >= 0.6) parent.set(find(p.a), find(p.b));
  const clusters = new Map<string, string[]>();
  for (const c of codes) (clusters.get(find(c)) ?? clusters.set(find(c), []).get(find(c))!).push(c);
  const features = (cs: string[]) => { const count = new Map<string, number>(); for (const c of cs) for (const x of vec.get(c)!) count.set(x, (count.get(x) ?? 0) + 1); return [...count].filter(([, n]) => n === cs.length).map(([x]) => x); };
  return {
    method: 'Each country is described by the set of features recorded in its published legal and policy records (kind and AI relation, governance themes, and requirement flags set to yes). Similarity is the Jaccard index of two sets; clusters join countries with similarity of at least 0.6 (single linkage). This is an analysis of recorded features, not a judgement, and changes as records are added. Countries with fewer than three recorded features are left out.',
    countries: codes.length,
    clusters: [...clusters.values()].filter((c) => c.length > 1).map((c) => ({ members: c, shared: features(c) })).sort((a, b) => b.members.length - a.members.length),
    mostSimilar: pairs.sort((a, b) => b.s - a.s).slice(0, 15),
    mostDifferent: pairs.filter((p) => p.s < 0.3).sort((a, b) => a.s - b.s).slice(0, 15),
  };
}

export async function trends(db: Db) {
  const year = earliestYear(['r.adopted_on', 'r.published_on', 'r.introduced_on', 'r.announced_on']);
  const byTheme = (await db.query<{ theme: string; year: string; n: number; countries: number }>(`SELECT t AS theme, ${year} AS year, count(*)::int AS n, count(DISTINCT r.country)::int AS countries
    FROM intel_records r, unnest(r.themes) t WHERE ${PUB} AND ${year} IS NOT NULL GROUP BY 1, 2 ORDER BY 1, 2`)).rows;
  const drivers = (await db.query<{ theme: string; country: string; n: number }>(`SELECT t AS theme, r.country, count(*)::int AS n FROM intel_records r, unnest(r.themes) t WHERE ${PUB} AND r.country IS NOT NULL GROUP BY 1, 2 ORDER BY 3 DESC`)).rows;
  const byKind = (await db.query<{ kind: string; year: string; n: number }>(`SELECT r.kind, ${year} AS year, count(*)::int AS n FROM intel_records r WHERE ${PUB} AND ${year} IS NOT NULL GROUP BY 1, 2 ORDER BY 2`)).rows;
  const bySector = (await db.query<{ sector: string; n: number; countries: number }>(`SELECT s AS sector, count(*)::int AS n, count(DISTINCT r.country)::int AS countries FROM intel_records r, unnest(r.sectors) s WHERE ${PUB} GROUP BY 1 ORDER BY 2 DESC`)).rows;
  return {
    themes: THEMES.map(([code, name, description]) => ({ code, name, description, years: byTheme.filter((x) => x.theme === code).map(({ year, n, countries }) => ({ year, n, countries })), drivers: drivers.filter((d) => d.theme === code).slice(0, 6) })).filter((t) => t.years.length),
    byKind, sectors: bySector.map((s) => ({ ...s, name: SECTORS.find(([c]) => c === s.sector)?.[1] ?? s.sector })),
    method: 'Records are counted in the year of their earliest recorded milestone (adopted, published, introduced or announced). A theme is counted when an editor or the verified extraction tagged the record with it.',
  };
}

export async function graph(db: Db, opts: { country?: string; limit?: number } = {}) {
  const params: unknown[] = [];
  let where = PUB;
  if (opts.country) { params.push(opts.country); where += ` AND (r.country = $1 OR r.id IN (SELECT to_id FROM intel_relationships x JOIN intel_records y ON y.id = x.from_id WHERE y.country = $1))`; }
  const recs = (await db.query<any>(`SELECT r.id, r.title, r.kind, r.subtype, r.country, r.status FROM intel_records r WHERE ${where} ORDER BY r.updated_at DESC LIMIT ${opts.limit ?? 300}`, params)).rows;
  const ids = recs.map((r) => r.id);
  const rels = ids.length ? (await db.query<any>(`SELECT from_id, to_id, type FROM intel_relationships WHERE state = 'published' AND from_id = ANY($1::uuid[]) AND to_id = ANY($1::uuid[])`, [ids])).rows : [];
  const ri = ids.length ? (await db.query<any>(`SELECT x.record_id, i.id, i.name, i.type, i.country FROM intel_record_institutions x JOIN intel_institutions i ON i.id = x.institution_id WHERE x.record_id = ANY($1::uuid[]) AND i.state = 'published'`, [ids])).rows : [];
  const com = (await db.query<any>(`SELECT country, framework, role, agreement_id FROM intel_commitments WHERE state = 'published' ${opts.country ? 'AND country = $1' : ''}`, opts.country ? [opts.country] : [])).rows;
  const countries = [...new Set([...recs.map((r) => r.country), ...com.map((c) => c.country)].filter(Boolean))];
  const nodes = [
    ...countries.map((c) => ({ id: `c:${c}`, type: 'country', label: c })),
    ...recs.map((r) => ({ id: `r:${r.id}`, type: r.kind === 'agreement' ? 'agreement' : 'record', label: r.title, kind: r.kind, status: r.status, country: r.country })),
    ...[...new Map(ri.map((i) => [i.id, i])).values()].map((i) => ({ id: `i:${i.id}`, type: 'institution', label: i.name, country: i.country })),
    ...[...new Set(com.filter((c) => !c.agreement_id).map((c) => c.framework))].map((f) => ({ id: `f:${f}`, type: 'framework', label: f })),
  ];
  const edges = [
    ...recs.filter((r) => r.country).map((r) => ({ from: `c:${r.country}`, to: `r:${r.id}`, type: 'has' })),
    ...rels.map((x) => ({ from: `r:${x.from_id}`, to: `r:${x.to_id}`, type: x.type })),
    ...ri.map((x) => ({ from: `i:${x.id}`, to: `r:${x.record_id}`, type: 'responsible' })),
    ...com.map((c) => ({ from: `c:${c.country}`, to: c.agreement_id ? `r:${c.agreement_id}` : `f:${c.framework}`, type: c.role })),
  ].filter((e) => nodes.some((n) => n.id === e.from) && nodes.some((n) => n.id === e.to));
  return { nodes, edges };
}

export async function calendar(db: Db, opts: { from?: string; to?: string; country?: string } = {}) {
  const from = opts.from ?? new Date().toISOString().slice(0, 10), to = opts.to ?? `${Number(from.slice(0, 4)) + 2}${from.slice(4)}`;
  const params: unknown[] = [from, to];
  let extra = '';
  if (opts.country) { params.push(opts.country); extra = ` AND (m.country = $3 OR m.country = 'EU' AND EXISTS (SELECT 1 FROM intel_group_members g WHERE g.group_code = 'eu' AND g.country = $3))`; }
  return (await db.query<any>(`SELECT m.id, m.kind, m.title, m.due_on, m.status, m.country, m.source_url, m.record_id, r.title AS record_title, c.name AS country_name, c.slug
    FROM intel_milestones m LEFT JOIN intel_records r ON r.id = m.record_id LEFT JOIN countries c ON c.code = m.country
    WHERE m.state = 'published' AND m.due_on >= $1 AND m.due_on <= $2 ${extra} ORDER BY m.due_on, m.id LIMIT 500`, params)).rows;
}

/** From formal adoption to practice, per adopted AI-relevant legal instrument. */
export async function implementationTracker(db: Db, opts: { country?: string } = {}) {
  const params: unknown[] = [];
  let extra = '';
  if (opts.country) { params.push(opts.country); extra = ' AND r.country = $1'; }
  const recs = (await db.query<any>(`SELECT r.id, r.title, r.country, c.name AS country_name, c.slug, r.status, r.adopted_on, r.published_on, r.in_force_on, r.applicable_on, r.enforcement_on
    FROM intel_records r LEFT JOIN countries c ON c.code = r.country WHERE ${PUB} AND r.kind = 'legal' AND r.ai_relation IN ('ai_specific','ai_provisions') AND r.status IN (${q(ADOPTED)}) ${extra} ORDER BY r.adopted_on DESC NULLS LAST`, params)).rows;
  if (!recs.length) return [];
  const ids = recs.map((r) => r.id);
  const ms = (await db.query<any>(`SELECT record_id, kind, title, due_on, status FROM intel_milestones WHERE state = 'published' AND record_id = ANY($1::uuid[]) ORDER BY due_on`, [ids])).rows;
  const up = (await db.query<any>(`SELECT record_id, kind, title, happened_on FROM intel_implementation WHERE state = 'published' AND record_id = ANY($1::uuid[]) ORDER BY happened_on`, [ids])).rows;
  const enf = (await db.query<any>(`SELECT x.to_id AS record_id, count(*)::int AS n FROM intel_relationships x JOIN intel_records e ON e.id = x.from_id WHERE x.type IN ('enforces','interprets') AND e.state = 'published' AND x.to_id = ANY($1::uuid[]) GROUP BY 1`, [ids])).rows;
  const today = new Date().toISOString().slice(0, 10);
  return recs.map((r) => {
    const mine = ms.filter((m) => m.record_id === r.id);
    const overdue = mine.filter((m) => m.status === 'scheduled' && m.due_on < today);
    return { ...r, milestones: mine, updates: up.filter((u) => u.record_id === r.id), enforcement: enf.find((e) => e.record_id === r.id)?.n ?? 0,
      summary: { met: mine.filter((m) => m.status === 'met').length, scheduled: mine.filter((m) => m.status === 'scheduled' && m.due_on >= today).length, delayed: mine.filter((m) => ['delayed', 'missed'].includes(m.status)).length, unconfirmed: overdue.length },
      gaps: [overdue.length && `${overdue.length} milestone(s) past their date without confirmation`, !up.length && 'No implementation step recorded yet'].filter(Boolean) };
  });
}

export const METHODOLOGY = { indicators: INDICATORS, institutionRule: INSTITUTION_RULE, stages: STAGES, stageNote: STAGE_NOTE, coverage: COVERAGE_RULE, dimensions: DIMENSIONS };
