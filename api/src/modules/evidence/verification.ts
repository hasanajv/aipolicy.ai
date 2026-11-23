// Record-level verification dimensions (M1.9; docs/VERIFICATION-DIMENSIONS.md; data-architecture.md §6).
//
// For every PUBLISHED record of the four public datasets (Law & Standards records and institutions, Incident Map cases,
// Algorithm Register entries) eight separate dimensions are derived: source accessibility, source authority, retrieval,
// claim-to-source support, completeness, classification confidence, human review and current-status verification.
// They are never combined into one score. Each value comes from a fixed rule over what the dataset already records (its
// own verification outcome, provenance and workflow labels — copied verbatim into `native`, never changed) and over the
// claims of ev_claims (M1.8). A value no rule can give is "not_recorded", never a guess.
//
// The pure functions `derive*` are the rules (tested per native value); `syncVerification` writes ev_verification
// idempotently (an unchanged value keeps its row; a change supersedes it; a record no longer published loses its current
// rows) and reconciles. Reads the dataset tables in SQL only (rule R4). Admin only: no public route reads these rows.
import crypto from 'node:crypto';
import type { Db } from '../../db.js';
import { DIMENSIONS } from './vocab.js';
import { getSetting } from '../config/store.js';
import { FIELD_RULES, SUBJECTS, type DatasetSubject } from '../quality/fields.js';
import { completeness, ISO_PARTIAL_DATE } from '../quality/validate.js';

export const RECORD_DIMENSIONS = ['source_accessibility', 'source_authority', 'retrieval', 'claim_support', 'completeness', 'classification_confidence', 'human_review', 'current_status'] as const;
export type Dimension = (typeof RECORD_DIMENSIONS)[number];
export interface DimValue { dimension: Dimension; value: string; basis: string; detail?: Record<string, unknown>; native?: Record<string, unknown> }

/** Admin labels (internal wording; the public wording of each value is M1.10 and needs the owner's approval). */
export const DIMENSION_LABELS: Record<Dimension, string> = {
  source_accessibility: 'Source accessibility', source_authority: 'Source authority', retrieval: 'Retrieval', claim_support: 'Claim-to-source support',
  completeness: 'Completeness', classification_confidence: 'Classification confidence', human_review: 'Human review', current_status: 'Current-status verification',
};
export const VALUE_LABELS: Record<string, string> = {
  ...Object.assign({}, ...Object.values(DIMENSIONS)),
  complete: 'Complete', missing_required: 'A required field is missing', missing_optional: 'Optional fields missing',
  possibly_outdated: 'Possibly outdated', superseded: 'Superseded', not_confirmed: 'Checked, current status not confirmed', not_checked: 'Not checked',
  not_recorded: 'Not recorded',
  bulk_published_no_individual_review: 'Bulk-published, not individually reviewed',
};
export const valueLabel = (v: string) => {
  const m = /^(confirmed_current_at|stated_as_of):(.+)$/.exec(v);
  if (m) return m[1] === 'confirmed_current_at' ? `Confirmed current on ${m[2]}` : `As stated by the source on ${m[2]} (not re-confirmed)`;
  return VALUE_LABELS[v] ?? v;
};

// ------------------------------------------------------------------ mapping tables (native value → dimension value)
/** Law & Standards verification_outcome (intel/verify.ts) → claim-to-source support. */
export const OUTCOME_SUPPORT: Record<string, string> = {
  verified_primary: 'supported', verified_multiple: 'supported', secondary_only: 'supported', partially_verified: 'partly_supported', outdated: 'partly_supported',
  contradicted: 'contradicted', unable_to_verify: 'not_stated', access_blocked: 'not_assessed', broken_link: 'not_assessed', not_applicable: 'not_assessed',
};
/** Outcomes that decide accessibility themselves (the engine could not reach the decisive source). */
export const OUTCOME_ACCESS: Record<string, string> = { access_blocked: 'blocked', broken_link: 'broken' };
/** Outcomes that confirm the recorded status as current on the date of the check. */
export const OUTCOME_CONFIRMS_STATUS = new Set(['verified_primary', 'verified_multiple']);
/** Incident Map source type (im_sources.type) → authority tier (official primary documents → 1; studies, press, NGOs → 3; the operator's own statement → 4). */
export const INCIDENT_SOURCE_TIER: Record<string, string> = {
  court_ruling: 'tier1_official_primary', regulator_decision: 'tier1_official_primary', official_report: 'tier1_official_primary', legislative_record: 'tier1_official_primary',
  peer_reviewed_study: 'tier3_reputable_secondary', press: 'tier3_reputable_secondary', ngo_report: 'tier3_reputable_secondary', operator_statement: 'tier4_other',
};
/** Register *_basis → classification confidence (as in M1.8's claims). */
export const BASIS_CONFIDENCE: Record<string, string> = { source_field: 'stated_by_source', rule: 'keyword_rule', extracted: 'extracted', ai_suggested: 'ai_suggested', human_confirmed: 'human_confirmed', not_coded: 'not_coded' };
/** Weakest first: a record is as confident as its weakest coded field. */
const CONFIDENCE_ORDER = ['ai_suggested', 'keyword_rule', 'extracted', 'stated_by_source', 'human_confirmed'];
export const REGISTER_CODED = [['policy_area', 'policy_area_basis'], ['function', 'function_basis'], ['technology', 'technology_basis'], ['automation_level', 'automation_basis']] as const;

/** A bulk publication or import is never a person's review (the same rule as M1.8's BULK_ACTOR_SQL). */
export const isBulkActor = (s: unknown) => typeof s === 'string' && (/^snapshot/i.test(s) || /^import/i.test(s) || /publication$/i.test(s));
const isAutomaticActor = (s: unknown) => typeof s === 'string' && /automatic|pipeline/i.test(s);

// ------------------------------------------------------------------ claim aggregates (from ev_claims)
export interface ClaimAgg { n: number; access: string[]; retrieval: string[]; tiers: string[]; support: string[]; types: string[]; evidence_tiers: string[] }
const EMPTY: ClaimAgg = { n: 0, access: [], retrieval: [], tiers: [], support: [], types: [], evidence_tiers: [] };
const pick = (have: string[], order: string[]) => order.find((x) => have.includes(x)) ?? null;
const bestTier = (t: string[]) => [...t].sort()[0] ?? null;   // tier1_… < tier2_… < …

function accessFrom(a: ClaimAgg) { return pick(a.access, ['retrieved', 'blocked', 'broken', 'error', 'not_collected_paid', 'not_attempted']) ?? 'not_attempted'; }
function retrievalFrom(a: ClaimAgg) { return pick(a.retrieval, ['retrieved_and_read', 'retrieved_not_readable', 'retrieved_not_assessed', 'not_retrieved']) ?? 'not_retrieved'; }
function supportFrom(a: ClaimAgg) { return pick(a.support, ['contradicted', 'supported', 'partly_supported', 'not_stated', 'not_assessed']) ?? 'not_assessed'; }
const dateOf = (d: unknown) => (d instanceof Date ? d.toISOString().slice(0, 10) : typeof d === 'string' && d.length >= 10 ? d.slice(0, 10) : null);

// ------------------------------------------------------------------ the rules per dataset
/** Law & Standards record or institution (same verification engine and provenance). */
export function deriveLaw(r: any, a: ClaimAgg = EMPTY, subject: 'intel_records' | 'intel_institutions' = 'intel_records'): DimValue[] {
  const outcome: string | null = r.verification_outcome ?? null;
  const out: DimValue[] = [];
  const nativeV = { verification_outcome: outcome, verification_at: dateOf(r.verification_at) };
  // accessibility
  if (outcome && OUTCOME_ACCESS[outcome]) out.push({ dimension: 'source_accessibility', value: OUTCOME_ACCESS[outcome]!, basis: 'verification outcome: the decisive source refused automated access or no longer exists', native: nativeV });
  else out.push({ dimension: 'source_accessibility', value: a.access.length ? accessFrom(a) : 'not_attempted', basis: a.access.length ? 'source checks of the verification engine (best result among the record\'s checks)' : 'no source check recorded for this record', detail: { checks: a.access.length ? a.n : 0 }, native: nativeV });
  // authority
  const checkTier = bestTier(a.tiers), evTier = bestTier(a.evidence_tiers);
  out.push(checkTier ? { dimension: 'source_authority', value: checkTier, basis: 'best authority tier among the retrieved sources of the verification engine' }
    : evTier ? { dimension: 'source_authority', value: evTier, basis: 'best evidence grade recorded with the record (A→tier 1, B→2, C/D→3, E→4); not retrieved by the platform' }
      : { dimension: 'source_authority', value: 'not_recorded', basis: 'no graded or checked source' });
  // retrieval
  out.push({ dimension: 'retrieval', value: retrievalFrom(a), basis: a.retrieval.length ? 'retrievals recorded by the verification engine' : 'no retrieval recorded' });
  // claim support (from the engine's record-level outcome); a bill is never shown as more than partly supported
  let support = outcome ? OUTCOME_SUPPORT[outcome] ?? 'not_assessed' : 'not_assessed';
  let supportBasis = outcome ? `verification outcome "${outcome}"` : 'no verification decision recorded';
  if (r.subtype === 'bill' && support === 'supported') { support = 'partly_supported'; supportBasis += '; a bill is never shown as more than partly supported (verification rule)'; }
  out.push({ dimension: 'claim_support', value: support, basis: supportBasis, native: { ...nativeV, confidence_existence: r.confidence_existence ?? null, confidence_status: r.confidence_status ?? null, subtype: r.subtype ?? null } });
  // completeness
  const c = completeness(r, FIELD_RULES[subject]);
  out.push({ dimension: 'completeness', value: c.value, basis: 'required and optional fields of the dataset (shared validation library)', detail: { missing_required: c.required, missing_optional: c.optional } });
  // human review
  const by = r.verified_by ?? null, verification = subject === 'intel_records' ? r.verification ?? null : null;
  const reviewNative: Record<string, unknown> = { verified_by_kind: by == null ? null : isBulkActor(by) ? 'bulk publication' : isAutomaticActor(by) ? 'automatic' : 'person', ...(subject === 'intel_records' ? { verification } : {}) };
  let review: string, reviewBasis: string, reviewDetail: Record<string, unknown> | undefined;
  const editorReviewed = subject === 'intel_records' && r.editor_review_state === 'reviewed' && r.editor_reviewed_at;
  // M2.6: a bulk-published record an editor has reviewed one by one (law_reviews). The date is shown; the name is not.
  if (editorReviewed) { review = 'individually_reviewed'; const on = dateOf(r.editor_reviewed_at); reviewBasis = `reviewed one by one against the primary source by an editor (primary-source review) on ${on}`; reviewDetail = { reviewed_on: on }; Object.assign(reviewNative, { editor_review: 'reviewed' }); }
  // A bulk-published record stays "bulk-published" until that review, even when a later approved correction named a person.
  else if (subject === 'intel_records' && r.bulk_published_by) { review = 'bulk_published_no_individual_review'; reviewBasis = 'published from a research snapshot in bulk ("Snapshot … publication"): not individually reviewed'; }
  else if (by && isBulkActor(by)) { review = 'bulk_published_no_individual_review'; reviewBasis = 'published from a research snapshot in bulk ("Snapshot … publication"): not individually reviewed'; }
  else if (subject === 'intel_records' ? verification === 'human' && by && !isAutomaticActor(by) : by && !isAutomaticActor(by)) { review = 'individually_reviewed'; reviewBasis = 'verified by a named person'; }
  else { review = 'not_reviewed'; reviewBasis = subject === 'intel_records' && verification === 'automatic' ? 'approved by the automatic rules' : 'no individual review recorded'; }
  out.push({ dimension: 'human_review', value: review, basis: reviewBasis, ...(reviewDetail ? { detail: reviewDetail } : {}), native: reviewNative });
  // classification confidence
  const ai = subject === 'intel_records' ? ['ai', 'mixed'].includes(r.analysis_origin) || r.origin === 'pipeline' : isBulkActor(by);
  out.push(review === 'individually_reviewed' ? { dimension: 'classification_confidence', value: 'human_confirmed', basis: 'classified record reviewed by a named person' }
    : ai ? { dimension: 'classification_confidence', value: 'ai_suggested', basis: subject === 'intel_records' ? 'classified by AI-assisted research (analysis_origin / origin), not individually confirmed' : 'from the AI-assisted research snapshot, not individually confirmed', native: subject === 'intel_records' ? { analysis_origin: r.analysis_origin ?? null, origin: r.origin ?? null } : {} }
      : { dimension: 'classification_confidence', value: 'not_recorded', basis: 'how the classification was made is not recorded' });
  // current status
  const at = dateOf(r.verification_at);
  out.push(outcome === 'outdated' ? { dimension: 'current_status', value: 'possibly_outdated', basis: 'a source reports a later change (verification outcome "outdated")', native: nativeV }
    : outcome && OUTCOME_CONFIRMS_STATUS.has(outcome) && at ? { dimension: 'current_status', value: `confirmed_current_at:${at}`, basis: `the recorded status was confirmed by the check of ${at}`, native: nativeV }
      : outcome ? { dimension: 'current_status', value: 'not_confirmed', basis: `checked${at ? ` on ${at}` : ''}; the status was not confirmed (outcome "${outcome}")`, native: nativeV }
        : { dimension: 'current_status', value: 'not_checked', basis: 'no verification decision recorded' });
  return out;
}

/** Incident Map case. legal_status / status_group / evidence_grade stay the case's own procedural labels (native). */
export function deriveIncident(r: any, a: ClaimAgg = EMPTY): DimValue[] {
  const tiers = a.types.map((t) => INCIDENT_SOURCE_TIER[t]).filter((x): x is string => !!x);
  const bulk = isBulkActor(r.published_by);
  const out: DimValue[] = [
    { dimension: 'source_accessibility', value: a.access.length ? accessFrom(a) : 'not_attempted', basis: 'the platform\'s own link check of the case sources (not yet run = not attempted)', detail: { sources: a.n } },
    bestTier(tiers) ? { dimension: 'source_authority', value: bestTier(tiers)!, basis: 'best source type among the case sources (court, regulator, official report, legislative record → tier 1; study, press, NGO → tier 3; the operator\'s statement → tier 4)', native: { source_types: [...a.types].sort() } }
      : { dimension: 'source_authority', value: 'not_recorded', basis: 'no source type recorded', native: { source_types: [...a.types].sort() } },
    { dimension: 'retrieval', value: retrievalFrom(a), basis: 'retrievals as recorded by the research snapshot builder' },
    { dimension: 'claim_support', value: supportFrom(a), basis: a.support.some((s) => s !== 'not_assessed') ? 'assessments recorded on the case sources' : 'no claim-to-source assessment is recorded for the case sources', native: { evidence_grade: r.evidence_grade ?? null } },
  ];
  const c = completeness(r, FIELD_RULES.im_cases);
  out.push({ dimension: 'completeness', value: c.value, basis: 'the Incident Map specification\'s required fields and the optional fields the case page shows', detail: { missing_required: c.required, missing_optional: c.optional } });
  out.push(bulk ? { dimension: 'classification_confidence', value: 'not_recorded', basis: 'coded by the research collector; the method is not recorded on the case', native: { collector: r.collector ?? null, collector_confidence: r.collector_confidence ?? null } }
    : r.published_by ? { dimension: 'classification_confidence', value: 'human_confirmed', basis: 'published by a named editor after the editorial checklist', native: { collector: r.collector ?? null, collector_confidence: r.collector_confidence ?? null } }
      : { dimension: 'classification_confidence', value: 'not_recorded', basis: 'no publication record', native: { collector: r.collector ?? null } });
  out.push(bulk ? { dimension: 'human_review', value: 'bulk_published_no_individual_review', basis: 'published by the preview import, not by an editor', native: { published_by_kind: 'import' } }
    : r.published_by ? { dimension: 'human_review', value: 'individually_reviewed', basis: 'published by a named editor', native: { published_by_kind: 'person' } }
      : { dimension: 'human_review', value: 'not_reviewed', basis: 'no publication record' });
  const asOf = typeof r.status_as_of === 'string' && ISO_PARTIAL_DATE.test(r.status_as_of) ? r.status_as_of : null;
  out.push(r.status_review_due ? { dimension: 'current_status', value: 'possibly_outdated', basis: 'the monthly check flagged the status for review (older than the review period)', native: { status_as_of: asOf, legal_status: r.legal_status ?? null, status_group: r.status_group ?? null } }
    : asOf ? { dimension: 'current_status', value: `stated_as_of:${asOf}`, basis: 'the legal status as the sources stated it on that date; not re-confirmed since', native: { legal_status: r.legal_status ?? null, status_group: r.status_group ?? null } }
      : { dimension: 'current_status', value: 'not_checked', basis: 'no status date recorded' });
  return out;
}

/** Algorithm Register entry: the entry is the source's own record, read from the dataset the source publishes. */
export function deriveRegister(r: any, a: ClaimAgg = EMPTY): DimValue[] {
  const coded = REGISTER_CODED.map(([f, b]) => ({ field: f, basis: r[b] ?? 'not_coded', confidence: BASIS_CONFIDENCE[r[b] ?? 'not_coded'] ?? 'not_coded' }));
  const used = coded.filter((x) => x.confidence !== 'not_coded');
  const weakest = used.length ? CONFIDENCE_ORDER.find((c) => used.some((x) => x.confidence === c)) ?? 'not_coded' : 'not_coded';
  const c = completeness(r, FIELD_RULES.algo_systems);
  const asOf = dateOf(r.retrieved_at);
  return [
    { dimension: 'source_accessibility', value: a.access.length ? accessFrom(a) : r.retrieved_at ? 'retrieved' : 'not_attempted', basis: 'the source dataset was retrieved and this entry read from it' },
    { dimension: 'source_authority', value: bestTier(a.tiers) ?? 'not_recorded', basis: 'authority tier of the Register source in the source registry', native: { register_kind: r.source_kind ?? null } },
    { dimension: 'retrieval', value: a.retrieval.length ? retrievalFrom(a) : r.retrieved_at ? 'retrieved_and_read' : 'not_retrieved', basis: 'the dataset file or page was retrieved and read by the Register adapter' },
    { dimension: 'claim_support', value: 'not_assessed', basis: 'the entry reproduces the source\'s own record; no separate claim-to-source assessment is recorded' },
    { dimension: 'completeness', value: c.value, basis: 'the Register\'s required import fields and the optional fields the entry page shows', detail: { missing_required: c.required, missing_optional: c.optional } },
    { dimension: 'classification_confidence', value: weakest, basis: used.length ? 'the weakest provenance among the coded fields (policy area, function, technology, automation level)' : 'none of the four coded fields is coded',
      native: Object.fromEntries(coded.map((x) => [`${x.field}_basis`, x.basis])) },
    { dimension: 'human_review', value: 'not_reviewed', basis: 'Register entries describe what public bodies declare; they are not reviewed one by one' },
    asOf ? { dimension: 'current_status', value: `stated_as_of:${asOf}`, basis: 'the entry as the source listed it at the last retrieval; not re-confirmed by aipolicy', native: { source_updated: r.source_updated ?? null, last_seen: r.last_seen ?? null } }
      : { dimension: 'current_status', value: 'not_checked', basis: 'no retrieval date recorded' },
  ];
}

// ------------------------------------------------------------------ loading the published records
const lawCols = 'r.id::text AS id, r.kind, r.subtype, r.status, r.title, r.summary, r.country, r.official_url, r.institution_id, r.original_title, r.original_language, r.adopted_on, r.in_force_on, r.published_on, r.introduced_on, r.verification, r.verified_by, r.verification_outcome, r.verification_at, r.analysis_origin, r.origin';
/** The published predicate of each dataset's public routes (data-architecture.md §7, the same as pub_state = published). */
export const PUBLISHED_SQL: Record<DatasetSubject, string> = {
  intel_records: `r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL`,
  intel_institutions: `r.state = 'published' AND r.deleted_at IS NULL`,
  im_cases: `r.state = 'published'`,
  algo_systems: `r.hidden_at IS NULL AND r.withdrawn_at IS NULL`,
};
const LATEST_VERIFICATION = (col: string) => `LEFT JOIN LATERAL (SELECT v.confidence_existence, v.confidence_status FROM intel_record_verifications v WHERE v.${col} = r.id ORDER BY v.created_at DESC, v.id DESC LIMIT 1) v ON true`;
const LOAD: Record<DatasetSubject, string> = {
  intel_records: `SELECT ${lawCols}, v.confidence_existence, v.confidence_status, lr.state AS editor_review_state, lr.reviewed_at AS editor_reviewed_at, lr.bulk_published_by
    FROM intel_records r ${LATEST_VERIFICATION('record_id')} LEFT JOIN law_reviews lr ON lr.record_id = r.id WHERE ${PUBLISHED_SQL.intel_records}`,
  intel_institutions: `SELECT r.id::text AS id, r.name, r.type, r.country, r.website, r.mandate, r.established_on, r.original_name, r.verified_by, r.verification_outcome, r.verification_at, v.confidence_existence, v.confidence_status
    FROM intel_institutions r ${LATEST_VERIFICATION('institution_id')} WHERE ${PUBLISHED_SQL.intel_institutions}`,
  im_cases: `SELECT r.* FROM im_cases r WHERE ${PUBLISHED_SQL.im_cases}`,
  algo_systems: `SELECT r.id, r.source_id, r.entry_url, r.retrieved_at, r.jurisdiction, r.public_body, r.name_original, r.description_original, r.developer, r.start_date, r.language, r.name_en,
      r.source_updated, r.last_seen, ${REGISTER_CODED.map(([, b]) => `r.${b}`).join(', ')}, s.kind AS source_kind FROM algo_systems r LEFT JOIN algo_sources s ON s.id = r.source_id WHERE ${PUBLISHED_SQL.algo_systems}`,
};
/** Claims per subject (current, source row present). Law: only the engine's record-level checks decide access/retrieval/tier; evidence grades separately. */
const AGG: Record<DatasetSubject, string> = Object.fromEntries(SUBJECTS.map((t) => [t, `SELECT subject_id,
    count(*) FILTER (WHERE ${t === 'intel_records' || t === 'intel_institutions' ? `origin_table = 'intel_source_checks' AND origin_part = 'outcome'` : t === 'algo_systems' ? `origin_part = 'record'` : 'true'})::int AS n,
    array_remove(array_agg(DISTINCT source_accessibility) FILTER (WHERE ${t.startsWith('intel') ? `origin_table = 'intel_source_checks'` : t === 'algo_systems' ? `origin_part = 'record'` : 'true'}), NULL) AS access,
    array_remove(array_agg(DISTINCT retrieval) FILTER (WHERE ${t.startsWith('intel') ? `origin_table = 'intel_source_checks'` : t === 'algo_systems' ? `origin_part = 'record'` : 'true'}), NULL) AS retrieval,
    array_remove(array_agg(DISTINCT source_authority) FILTER (WHERE ${t.startsWith('intel') ? `origin_table = 'intel_source_checks' AND source_accessibility = 'retrieved'` : t === 'algo_systems' ? `origin_part = 'record'` : 'true'}), NULL) AS tiers,
    array_remove(array_agg(DISTINCT source_authority) FILTER (WHERE origin_table = 'intel_evidence'), NULL) AS evidence_tiers,
    array_remove(array_agg(DISTINCT claim_support) FILTER (WHERE ${t === 'algo_systems' ? `origin_part = 'record'` : 'true'}), NULL) AS support,
    array_remove(array_agg(DISTINCT native->>'type') FILTER (WHERE origin_table = 'im_sources'), NULL) AS types
  FROM ev_claims WHERE subject_type = '${t}' AND superseded_at IS NULL AND legacy_missing_at IS NULL GROUP BY subject_id`])) as Record<DatasetSubject, string>;

export function deriveFor(t: DatasetSubject, row: any, agg?: ClaimAgg): DimValue[] {
  return t === 'im_cases' ? deriveIncident(row, agg) : t === 'algo_systems' ? deriveRegister(row, agg) : deriveLaw(row, agg, t);
}

const hashOf = (d: DimValue) => crypto.createHash('md5').update(JSON.stringify([d.value, d.basis, d.detail ?? {}, d.native ?? {}])).digest('hex');

export interface VerificationReconciliation { check: string; expected: number; actual: number; ok: boolean }
export class VerificationReconciliationError extends Error {
  constructor(public readonly reconciliation: VerificationReconciliation[]) { super(`verification reconciliation failed: ${reconciliation.filter((r) => !r.ok).map((r) => r.check).join(', ')}`); }
}
export interface VerificationSyncResult {
  stats: { records: Record<string, number>; rows_created: number; rows_superseded: number; rows_unchanged: number };
  reconciliation: VerificationReconciliation[];
  totals: Record<string, Record<string, Record<string, number>>>;
}

/** Recompute the dimensions of every published record. One transaction; a failed reconciliation rolls it back. */
export async function syncVerification(outer: Db, by = 'verification-sync'): Promise<VerificationSyncResult> {
  return outer.transaction(async (db) => {
    const stats = { records: {} as Record<string, number>, rows_created: 0, rows_superseded: 0, rows_unchanged: 0 };
    await db.exec(`DROP TABLE IF EXISTS ev_ver_new; CREATE TEMP TABLE ev_ver_new (subject_type text, subject_id text, dimension text, value text, basis text, detail jsonb, native jsonb, value_hash text)`);
    for (const t of SUBJECTS) {
      const rows = (await db.query<any>(LOAD[t])).rows;
      const aggs = new Map((await db.query<any>(AGG[t])).rows.map((x) => [String(x.subject_id), { n: x.n, access: x.access ?? [], retrieval: x.retrieval ?? [], tiers: x.tiers ?? [], support: x.support ?? [], types: x.types ?? [], evidence_tiers: x.evidence_tiers ?? [] } as ClaimAgg]));
      stats.records[t] = rows.length;
      const batch: unknown[] = [];
      const flush = async () => {
        if (!batch.length) return;
        await db.query(`INSERT INTO ev_ver_new SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(subject_type text, subject_id text, dimension text, value text, basis text, detail jsonb, native jsonb, value_hash text)`, [JSON.stringify(batch)]);
        batch.length = 0;
      };
      for (const r of rows) {
        for (const d of deriveFor(t, r, aggs.get(String(r.id)))) {
          batch.push({ subject_type: t, subject_id: String(r.id), dimension: d.dimension, value: d.value, basis: d.basis, detail: d.detail ?? {}, native: d.native ?? {}, value_hash: hashOf(d) });
          if (batch.length >= 2000) await flush();
        }
      }
      await flush();
    }
    await db.exec(`CREATE INDEX ev_ver_new_idx ON ev_ver_new (subject_type, subject_id, dimension); ANALYZE ev_ver_new`);
    stats.rows_superseded = (await db.query(`UPDATE ev_verification v SET current = false, superseded_at = now() WHERE v.current AND v.subject_type = ANY($1::text[])
      AND NOT EXISTS (SELECT 1 FROM ev_ver_new n WHERE n.subject_type = v.subject_type AND n.subject_id = v.subject_id AND n.dimension = v.dimension AND n.value_hash = v.value_hash) RETURNING v.id`, [SUBJECTS])).rows.length;
    stats.rows_created = (await db.query(`INSERT INTO ev_verification (subject_type, subject_id, dimension, value, basis, detail, native, method, assessed_by, value_hash)
      SELECT n.subject_type, n.subject_id, n.dimension, n.value, n.basis, n.detail, n.native, 'program', $1, n.value_hash FROM ev_ver_new n
      WHERE NOT EXISTS (SELECT 1 FROM ev_verification v WHERE v.current AND v.subject_type = n.subject_type AND v.subject_id = n.subject_id AND v.dimension = n.dimension) RETURNING id`, [by])).rows.length;
    const total = await one(db, `SELECT count(*)::int AS n FROM ev_ver_new`);
    stats.rows_unchanged = total - stats.rows_created;

    // ---------------------------------------------------------------- reconciliation
    const rec: VerificationReconciliation[] = [];
    const push = (check: string, expected: number, actual: number) => rec.push({ check, expected, actual, ok: expected === actual });
    for (const t of SUBJECTS) {
      push(`${t}: current rows = published records × ${RECORD_DIMENSIONS.length}`, stats.records[t]! * RECORD_DIMENSIONS.length, await one(db, `SELECT count(*)::int AS n FROM ev_verification WHERE current AND subject_type = '${t}'`));
      push(`${t}: published records without all dimensions`, 0, await one(db, `SELECT count(*)::int AS n FROM (SELECT r.id::text FROM ${t} r WHERE ${PUBLISHED_SQL[t]}) p(id)
        WHERE (SELECT count(*) FROM ev_verification v WHERE v.current AND v.subject_type = '${t}' AND v.subject_id = p.id) <> ${RECORD_DIMENSIONS.length}`));
    }
    // Bulk-published = a snapshot actor, or a law_reviews row (M2.6) not yet reviewed by an editor.
    const BULK = `(r.verified_by ILIKE 'snapshot%' OR EXISTS (SELECT 1 FROM law_reviews lr WHERE lr.record_id = r.id)) AND NOT EXISTS (SELECT 1 FROM law_reviews lr WHERE lr.record_id = r.id AND lr.state = 'reviewed')`;
    push('intel_records: snapshot-published records shown as bulk-published', await one(db, `SELECT count(*)::int AS n FROM intel_records r WHERE ${PUBLISHED_SQL.intel_records} AND ${BULK}`),
      await one(db, `SELECT count(*)::int AS n FROM ev_verification v JOIN intel_records r ON r.id::text = v.subject_id WHERE v.current AND v.subject_type = 'intel_records' AND v.dimension = 'human_review'
        AND v.value = 'bulk_published_no_individual_review' AND ${BULK}`));
    push('intel_records: records reviewed by an editor (M2.6) shown as individually reviewed', await one(db, `SELECT count(*)::int AS n FROM intel_records r JOIN law_reviews lr ON lr.record_id = r.id AND lr.state = 'reviewed' WHERE ${PUBLISHED_SQL.intel_records}`),
      await one(db, `SELECT count(*)::int AS n FROM ev_verification v JOIN law_reviews lr ON lr.record_id::text = v.subject_id AND lr.state = 'reviewed' WHERE v.current AND v.subject_type = 'intel_records' AND v.dimension = 'human_review' AND v.value = 'individually_reviewed'`));
    push('no bulk publication or import shown as an individual review', 0, await one(db, `SELECT count(*)::int AS n FROM ev_verification v WHERE v.current AND v.dimension = 'human_review' AND v.value = 'individually_reviewed' AND (
        (v.subject_type = 'intel_records' AND EXISTS (SELECT 1 FROM intel_records r WHERE r.id::text = v.subject_id AND NOT EXISTS (SELECT 1 FROM law_reviews lr WHERE lr.record_id = r.id AND lr.state = 'reviewed')
          AND (r.verified_by ILIKE 'snapshot%' OR r.verified_by ILIKE 'import%' OR r.verified_by ILIKE '%publication' OR EXISTS (SELECT 1 FROM law_reviews lr WHERE lr.record_id = r.id))))
        OR (v.subject_type = 'intel_institutions' AND EXISTS (SELECT 1 FROM intel_institutions r WHERE r.id::text = v.subject_id AND (r.verified_by ILIKE 'snapshot%' OR r.verified_by ILIKE 'import%' OR r.verified_by ILIKE '%publication')))
        OR (v.subject_type = 'im_cases' AND EXISTS (SELECT 1 FROM im_cases r WHERE r.id = v.subject_id AND (r.published_by ILIKE 'import%' OR r.published_by ILIKE 'snapshot%'))))`));
    push('no bill shown as supported', 0, await one(db, `SELECT count(*)::int AS n FROM ev_verification v JOIN intel_records r ON r.id::text = v.subject_id WHERE v.current AND v.subject_type = 'intel_records'
      AND v.dimension = 'claim_support' AND v.value = 'supported' AND r.subtype = 'bill'`));
    push('current rows of records that are not published', 0, await one(db, `SELECT count(*)::int AS n FROM ev_verification v WHERE v.current AND v.subject_type = ANY($1::text[]) AND NOT EXISTS (SELECT 1 FROM ev_ver_new n WHERE n.subject_type = v.subject_type AND n.subject_id = v.subject_id AND n.dimension = v.dimension)`, [SUBJECTS]));
    await db.exec(`DROP TABLE IF EXISTS ev_ver_new`);
    if (rec.some((r) => !r.ok)) throw new VerificationReconciliationError(rec);
    return { stats, reconciliation: rec, totals: await verificationTotals(db) };
  });
}
/**
 * Recompute the dimensions of ONE record now (after an editor's action, M2.6), with the same rules and the same
 * supersede-on-change behaviour as the nightly run. A record that is not published loses its current rows.
 */
export async function refreshRecordVerification(db: Db, t: DatasetSubject, id: string) {
  const row = (await db.query<any>(`SELECT * FROM (${LOAD[t]}) x WHERE x.id::text = $1`, [id])).rows[0];
  const agg = (await db.query<any>(`SELECT * FROM (${AGG[t]}) a WHERE a.subject_id = $1`, [id])).rows[0];
  const dims = row ? deriveFor(t, row, agg ? { n: agg.n, access: agg.access ?? [], retrieval: agg.retrieval ?? [], tiers: agg.tiers ?? [], support: agg.support ?? [], types: agg.types ?? [], evidence_tiers: agg.evidence_tiers ?? [] } : undefined) : [];
  let created = 0;
  const keep = new Set<string>();
  for (const d of dims) {
    const h = hashOf(d);
    keep.add(d.dimension);
    const cur = (await db.query<{ id: number; value_hash: string }>(`SELECT id, value_hash FROM ev_verification WHERE current AND subject_type = $1 AND subject_id = $2 AND dimension = $3`, [t, id, d.dimension])).rows[0];
    if (cur?.value_hash === h) continue;
    if (cur) await db.query(`UPDATE ev_verification SET current = false, superseded_at = now() WHERE id = $1`, [cur.id]);
    await db.query(`INSERT INTO ev_verification (subject_type, subject_id, dimension, value, basis, detail, native, method, assessed_by, value_hash) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,'program',$8,$9)`,
      [t, id, d.dimension, d.value, d.basis, JSON.stringify(d.detail ?? {}), JSON.stringify(d.native ?? {}), 'record refresh', h]);
    created++;
  }
  await db.query(`UPDATE ev_verification SET current = false, superseded_at = now() WHERE current AND subject_type = $1 AND subject_id = $2 AND NOT (dimension = ANY($3::text[]))`, [t, id, [...keep]]);
  return { created };
}
const one = async (db: Db, sql: string, p: unknown[] = []) => Number((await db.query<{ n: number }>(sql, p)).rows[0]!.n);

/** Counts of current values per record type and dimension. */
export async function verificationTotals(db: Db) {
  const out: Record<string, Record<string, Record<string, number>>> = {};
  for (const r of (await db.query<any>(`SELECT subject_type, dimension, CASE WHEN value LIKE '%:%' THEN split_part(value, ':', 1) ELSE value END AS value, count(*)::int AS n
      FROM ev_verification WHERE current GROUP BY 1, 2, 3 ORDER BY 1, 2, 4 DESC`)).rows) ((out[r.subject_type] ??= {})[r.dimension] ??= {})[r.value] = r.n;
  return out;
}

/** The current dimensions of one record (admin record views), with labels; an empty list when the record is not published. */
export async function recordVerification(db: Db, subjectType: DatasetSubject, id: string) {
  const rows = (await db.query<any>(`SELECT dimension, value, basis, detail, native, method, assessed_by, assessed_at FROM ev_verification WHERE current AND subject_type = $1 AND subject_id = $2`, [subjectType, id])).rows;
  const by = new Map(rows.map((r) => [r.dimension, r]));
  const earlier = await one(db, `SELECT count(*)::int AS n FROM ev_verification WHERE NOT current AND subject_type = $1 AND subject_id = $2`, [subjectType, id]);
  return {
    dimensions: rows.length ? RECORD_DIMENSIONS.filter((d) => by.has(d)).map((d) => {
      const r = by.get(d);
      return { dimension: d, label: DIMENSION_LABELS[d], value: r.value, value_label: valueLabel(r.value), basis: r.basis, detail: r.detail, native: r.native, method: r.method,
        assessed_at: r.assessed_at instanceof Date ? r.assessed_at.toISOString() : r.assessed_at };
    }) : [],
    superseded_values: earlier,
    note: rows.length ? null : 'Verification dimensions are derived for published records only (or the nightly derivation has not run since the record was published).',
  };
}

/**
 * M1.10 public form of a published record's dimensions: the dimension and its value CODE only — never the internal
 * basis, detail, native labels, method or who assessed it. Returned only when the configuration centre's
 * `publication.public_verification_dimensions` is on (off by default: the value labels are a DRAFT awaiting the owner,
 * site/src/content/drafts/public-fields.json). Null when the switch is off; [] when nothing is derived yet.
 */
export async function publicVerification(db: Db, subjectType: DatasetSubject, id: string): Promise<{ dimension: Dimension; value: string }[] | null> {
  if (!(await getSetting<boolean>(db, 'publication.public_verification_dimensions'))) return null;
  const rows = (await db.query<{ dimension: Dimension; value: string }>(`SELECT dimension, value FROM ev_verification WHERE current AND subject_type = $1 AND subject_id = $2`, [subjectType, id])).rows;
  const by = new Map(rows.map((r) => [r.dimension, r.value]));
  return RECORD_DIMENSIONS.filter((d) => by.has(d)).map((d) => ({ dimension: d, value: by.get(d)! }));
}
