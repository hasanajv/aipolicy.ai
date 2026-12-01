// aipolicy 2.0, Phase 2, WP2.1 — the common record layer of the Knowledge Engine (docs/KNOWLEDGE-ENGINE.md §2;
// migration 286). One shape for a record of any of the five storage families, read from the view `ke_records`, which
// reads the authoritative tables live (nothing copied). Each record carries its evidence class (Pillar 3 "Data quality",
// Part VIII) derived by ONE fixed rule from verification values the platform already keeps; this file holds the same
// rule in TypeScript (`evidenceClassOf`), and the test checks that SQL and TypeScript agree on every combination.
//
// The Bias Registry is never part of this layer. No AI. Read-only: nothing here writes a dataset table.
import type { Db } from '../../db.js';

export const EVIDENCE_CLASSES = ['verified', 'official_unverified', 'secondary_reporting', 'research_finding', 'ai_generated_interpretation', 'unverified_submission'] as const;
export type EvidenceClass = (typeof EVIDENCE_CLASSES)[number];

export interface EvidenceInputs {
  source_authority: string | null; human_review: string | null; claim_support: string | null; classification_confidence: string | null;
  research_source: boolean | null; submission: boolean | null;
}

const OFFICIAL = new Set(['tier1_official_primary', 'tier2_igo']);
const SECONDARY = new Set(['tier3_reputable_secondary', 'tier4_other']);

/** The evidence class rule (mirror of aip_ke_evidence_class, migration 286). First match wins; null = not classified. */
export function evidenceClassOf(i: EvidenceInputs): EvidenceClass | null {
  const reviewed = i.human_review === 'individually_reviewed';
  if (i.submission && !reviewed) return 'unverified_submission';
  if (reviewed && i.claim_support === 'supported') return 'verified';
  if (i.classification_confidence === 'ai_suggested' && !['supported', 'partly_supported'].includes(i.claim_support ?? 'not_assessed') && !reviewed) return 'ai_generated_interpretation';
  if (i.research_source) return 'research_finding';
  if (i.source_authority && OFFICIAL.has(i.source_authority)) return 'official_unverified';
  if (i.source_authority && SECONDARY.has(i.source_authority)) return 'secondary_reporting';
  return null;
}

/** Why a record has its class, in words, from the same inputs (shown with the class; never a score). */
export function evidenceBasis(i: EvidenceInputs): string {
  const c = evidenceClassOf(i);
  const parts = [`source authority: ${i.source_authority ?? 'not recorded'}`, `human review: ${i.human_review ?? 'not recorded'}`, `claim-to-source support: ${i.claim_support ?? 'not recorded'}`,
    `classification: ${i.classification_confidence ?? 'not recorded'}`];
  switch (c) {
    case 'unverified_submission': return `Submitted and not yet reviewed by a person (${parts[1]}).`;
    case 'verified': return `Reviewed individually by a person and supported by its source (${parts[1]}; ${parts[2]}).`;
    case 'ai_generated_interpretation': return `Classified with AI assistance and not supported by a source check yet (${parts[3]}; ${parts[2]}; ${parts[1]}).`;
    case 'research_finding': return 'The sources that establish the record are research publications; no official source.';
    case 'official_unverified': return `From an official source, not individually verified (${parts[0]}; ${parts[1]}).`;
    case 'secondary_reporting': return `From secondary reporting, not individually verified (${parts[0]}; ${parts[1]}).`;
    default: return `Not classified: no rule applies to what is recorded (${parts.join('; ')}).`;
  }
}

/** The record tables of the layer (rel_end_types codes) and the dataset each belongs to (null: per row). */
export const RECORD_TABLES: Record<string, string | null> = {
  intel_records: 'law-and-standards', intel_institutions: 'law-and-standards', im_cases: 'incident-map', algo_systems: 'algorithm-register', obs_records: null, gov_observations: 'governance-implementation',
};
export const isRecordTable = (t: string) => Object.prototype.hasOwnProperty.call(RECORD_TABLES, t);

/** Where each Pillar 1 common field comes from, per family (audit §7). Documentation served by GET /v1/records/meta. */
export const FIELD_MAP: Record<string, Record<string, string>> = {
  intel_records: { id: 'id (uuid), public_key', title: 'title', description: 'summary, else scope', country: 'country', responsible_institution: 'institution_id → intel_institutions.name',
    organisation: 'regulated_entities', published_on: 'published_on', adopted_on: 'adopted_on', in_force_on: 'in_force_on, else applicable_on', source_url: 'official_url',
    source_type: 'evidence grade', verification_status: 'verification_outcome / verification', last_verified_at: 'last_verified_at', provenance: 'origin, analysis_origin, created_by, evidence count' },
  intel_institutions: { id: 'id (uuid)', title: 'name', description: 'mandate', country: 'country', adopted_on: 'established_on', source_url: 'website', verification_status: 'verification_outcome',
    last_verified_at: 'last_verified_at', provenance: 'created_by, type' },
  im_cases: { id: 'id (IM-…)', title: 'title', description: 'summary', country: 'country, other_countries', responsible_institution: 'authority_entity_id → entity name',
    organisation: 'deployer; developer', published_on: 'date_key, else date_start', source_url: 'status_source_url, else the first source', source_type: 'type of the first source',
    verification_status: 'evidence grade / state', last_verified_at: 'latest of last_checked_at, last_reviewed_at', provenance: 'collector, import snapshot, sources' },
  algo_systems: { id: 'id (AR-…)', title: 'name_en, else name_original', description: 'description_original', country: 'jurisdiction', jurisdiction: 'subnational_unit, else jurisdiction',
    responsible_institution: 'public_body', organisation: 'developer', published_on: 'start_date', adopted_on: 'start_date', source_url: 'entry_url', source_type: 'register:<source id>',
    verification_status: 'src_status (as the register publishes it)', last_verified_at: 'retrieved_at', provenance: 'source_id, source_record_id, retrieved_at, content_hash, first/last seen' },
  obs_records: { id: 'id, key', title: 'title', description: 'summary', country: 'country, other_countries', responsible_institution: 'authority / institution / evaluator / adopting body (dataset table)',
    organisation: 'respondent / developer and deployer / organisation / author (dataset table)', published_on: 'published_on (dataset table), else date_key', adopted_on: 'decided_on / assessed_on / effective_on',
    source_url: 'the source that establishes the record, else the first', source_type: 'its source_type', verification_status: 'state / approval basis', last_verified_at: 'last_checked_at',
    provenance: 'origin, origin_ref, created_by_kind, approval basis, record version' },
  gov_observations: { id: 'id, indicator/jurisdiction/period', title: 'indicator name — jurisdiction', description: 'the value (or the missing-data state)', country: 'jurisdiction',
    published_on: 'as_of', source_url: 'source_url', source_type: 'source_publisher', verification_status: 'review_state / confirmation basis', last_verified_at: 'confirmed_at',
    provenance: 'origin, indicator version, confirmation basis, searched_on' },
};

const COLS = `record_key, subject_type, record_id, public_id, dataset, record_type, title, description, country, other_countries, jurisdiction, responsible_institution, organisation,
  published_on, adopted_on, in_force_on, source_url, source_type, source_authority, verification_status, human_review, claim_support, classification_confidence, research_source, submission,
  dims_basis, last_verified_at, pub_state, is_public, provenance, updated_at, evidence_class, last_verified_basis`;

/** What the date in `last_verified_at` is (ke_records.last_verified_basis, migration 366), and the label a reader is shown.
 *  Only 'verified' may be called verified: a verification run that ended "secondary only" is a check, and the retrieval
 *  date of an incident's sources says when they were last read, nothing more. */
export const LAST_VERIFIED_LABELS: Record<string, string> = {
  verified: 'Last verified', verification_run: 'Last checked', link_check_or_review: 'Last checked', sources_last_read: 'Sources last read',
  register_retrieved: 'Last retrieved from the register', link_check: 'Last checked', confirmed: 'Last confirmed',
};

const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v == null ? null : String(v));

/** One record in the common shape (null when absent, or when `publicOnly` and the record is not public). */
export async function commonRecord(db: Db, dataset: string, id: string, o: { publicOnly: boolean }) {
  if (!id || id.length > 200) return null;
  const r = (await db.query<any>(`SELECT ${COLS} FROM ke_records WHERE dataset = $1 AND (record_id = $2 OR public_id = $2) ${o.publicOnly ? 'AND is_public' : ''}
      ORDER BY (record_id = $2) DESC, subject_type LIMIT 1`, [dataset, id])).rows[0];
  if (!r) return null;
  return shape(r);
}

function shape(r: any) {
  const inputs: EvidenceInputs = { source_authority: r.source_authority, human_review: r.human_review, claim_support: r.claim_support, classification_confidence: r.classification_confidence,
    research_source: r.research_source, submission: r.submission };
  return {
    key: r.record_key as string, type: r.subject_type as string, id: r.record_id as string, public_id: r.public_id as string, dataset: r.dataset as string, record_type: r.record_type as string | null,
    title: r.title as string | null, description: r.description as string | null, country: r.country as string | null, other_countries: (r.other_countries ?? []) as string[], jurisdiction: r.jurisdiction as string | null,
    responsible_institution: r.responsible_institution as string | null, organisation: r.organisation as string | null,
    dates: { published_on: r.published_on as string | null, adopted_on: r.adopted_on as string | null, in_force_on: r.in_force_on as string | null },
    source: { url: r.source_url as string | null, type: r.source_type as string | null, authority: r.source_authority as string | null },
    verification: { status: r.verification_status as string | null, human_review: r.human_review as string | null, claim_support: r.claim_support as string | null,
      classification_confidence: r.classification_confidence as string | null, last_verified_at: iso(r.last_verified_at),
      last_verified_basis: (r.last_verified_basis ?? null) as string | null, last_verified_label: r.last_verified_basis ? LAST_VERIFIED_LABELS[r.last_verified_basis] ?? 'Last checked' : null, derived_from: r.dims_basis as string },
    evidence_class: r.evidence_class as EvidenceClass | null, evidence_basis: evidenceBasis(inputs),
    publication: { state: r.pub_state as string | null, public: !!r.is_public }, provenance: r.provenance as Record<string, unknown>, updated_at: iso(r.updated_at),
  };
}
export type CommonRecord = ReturnType<typeof shape>;

/** The history of a record: stored versions (rec_versions; observatory history) — counts and the latest change, never a diff of an unpublished state. */
export async function recordHistory(db: Db, type: string, id: string) {
  if (['intel_records', 'intel_institutions', 'im_cases', 'algo_systems'].includes(type)) {
    const r = (await db.query<any>(`SELECT count(*)::int AS n, max(at) AS last, min(at) AS first FROM rec_versions WHERE subject_type = $1 AND subject_id = $2`, [type, id])).rows[0];
    return { versions: r.n as number, first_recorded_at: iso(r.first), last_change_at: iso(r.last), kept_in: 'rec_versions' };
  }
  if (type === 'obs_records') {
    const r = (await db.query<any>(`SELECT count(*)::int AS n, max(at) AS last, min(at) AS first FROM obs_history WHERE record_id = $1`, [id])).rows[0];
    const c = (await db.query<any>(`SELECT count(*)::int AS n FROM obs_changes WHERE record_id = $1`, [id])).rows[0];
    return { versions: r.n as number, public_changes: c.n as number, first_recorded_at: iso(r.first), last_change_at: iso(r.last), kept_in: 'obs_history, obs_changes' };
  }
  if (type === 'gov_observations') {
    const r = (await db.query<any>(`SELECT created_at, updated_at, confirmed_at FROM gov_observations WHERE id::text = $1`, [id])).rows[0];
    return { versions: null, first_recorded_at: iso(r?.created_at), last_change_at: iso(r?.updated_at), kept_in: 'gov_observations (one row per coded value; a new coding is a new observation)' };
  }
  return null;
}

/** Counts per dataset, publication and evidence class (admin: all records; public meta: public records only). */
export async function evidenceSummary(db: Db, o: { publicOnly: boolean }) {
  const rows = (await db.query<any>(`SELECT dataset, subject_type, is_public, evidence_class, count(*)::int AS n,
      count(*) FILTER (WHERE source_url IS NULL OR btrim(source_url) = '')::int AS no_source_url,
      count(*) FILTER (WHERE last_verified_at IS NULL)::int AS no_last_verified
    FROM ke_records ${o.publicOnly ? 'WHERE is_public' : ''} GROUP BY 1, 2, 3, 4 ORDER BY 1, 2, 3, 4`)).rows;
  const out: Record<string, { total: number; public: number; by_class: Record<string, number>; public_by_class: Record<string, number>; public_without_source_url: number; public_without_last_verified: number }> = {};
  for (const r of rows) {
    const d = (out[r.dataset] ??= { total: 0, public: 0, by_class: {}, public_by_class: {}, public_without_source_url: 0, public_without_last_verified: 0 });
    const k = r.evidence_class ?? 'not_classified';
    d.total += r.n; d.by_class[k] = (d.by_class[k] ?? 0) + r.n;
    if (r.is_public) { d.public += r.n; d.public_by_class[k] = (d.public_by_class[k] ?? 0) + r.n; d.public_without_source_url += r.no_source_url; d.public_without_last_verified += r.no_last_verified; }
  }
  if (o.publicOnly) for (const d of Object.values(out)) { d.by_class = d.public_by_class; }
  return out;
}

export async function evidenceClassDefinitions(db: Db) {
  return (await db.query<{ code: string; label: string; definition: string; rule: string }>(`SELECT code, label, definition, rule FROM ke_evidence_classes ORDER BY position`)).rows;
}
