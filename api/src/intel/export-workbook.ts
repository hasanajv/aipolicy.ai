// The Hub workbook: an export OF the database (never a second copy that is edited by hand).
//
// Every row carries the id it has in the database, the vocabulary is the Hub taxonomy (taxonomy.ts), and the research
// variables of the original snapshot are preserved in the "Methodology and Codebook" sheet (codebook.json).
//
// Two scopes:
//   public    published records only. Safe to offer for download.
//   internal  also records that are not published and proposals awaiting verification, each clearly flagged
//             "awaiting verification", plus review reasons and reviewer notes. Never served publicly.
//
// Honest by construction: a record without a verification decision says "not yet verified"; a record without
// implementation rows says "Not assessed" (never a percentage); coverage is always given with its denominator.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import type { Db } from '../db.js';
import { ORIGINAL_DIR, ORIGINAL_VERSION } from './archive.js';
import { datasetTerms, type Licence } from '../modules/publishing/datasets.js';
import { computeVisibility, type Visibility } from '../modules/publishing/field-visibility.js';
import { LAW_DEVELOPMENT_FIELDS, LAW_INSTITUTION_FIELDS, LAW_RECORD_FIELDS } from './public-fields.js';
import { publicBinding } from './classify.js';
import { KINDS, SUBTYPES, LEGAL_STATUSES, POLICY_STATUSES, CONSULTATION_STATUSES, CASE_STATUSES, AGREEMENT_STATUSES, INSTITUTION_TYPES, DEVELOPMENT_CATEGORIES, FINDINGS, DIMENSIONS, GRADES,
  CRAWL_METHODS, SECTORS, THEMES, statusesFor, type Kind } from './taxonomy.js';

export type Scope = 'public' | 'internal';
const METHODOLOGY_VERSION = 'Hub methodology 1.0 (taxonomy.ts) + research snapshot codebook 2026-11 v1.0.0';
export const AWAITING = 'awaiting verification';
export const NOT_VERIFIED = 'not yet verified';
export const NOT_ASSESSED = 'Not assessed';

export interface Column { key: string; header: string; desc: string; width?: number; link?: boolean; internal?: boolean }
export interface SheetDef { name: string; about: string; columns: Column[]; rows: Record<string, unknown>[] }
export interface RunRef { id: string; period: string | null; label?: string; started_at: string | Date | null; finished_at: string | Date | null }
export interface Coverage {
  denominator: number; assessed: number; not_yet_verified: number; verified: number; verified_primary: number; verified_multiple: number; partially_verified: number;
  secondary_only: number; access_blocked: number; broken_link: number; contradicted: number; outdated: number; unable_to_verify: number; not_applicable: number;
}
export interface Dataset {
  scope: Scope; datasetVersion: string; extractedAt: Date; run: RunRef | null; methodologyVersion: string; sheets: SheetDef[];
  counts: Record<string, number>; coverage: Coverage; citation: string;
  /** The data licence (ds_datasets, migration 065); null while none is set. */
  licence: Licence | null;
  /** id → short content hash of every record, proposal and institution row: what "compare two monthly versions" compares. */
  snapshot: Record<string, string>;
}

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
const day = (v: unknown) => (v ? new Date(v as string).toISOString().slice(0, 10) : null);
const OUTCOMES: Record<string, string> = {
  verified_primary: 'Verified against a primary official source', verified_multiple: 'Verified against several independent sources', partially_verified: 'Partially verified (some fields unresolved)',
  secondary_only: 'Secondary sources only', access_blocked: 'Source could not be accessed', broken_link: 'Broken link', contradicted: 'Contradicted by a source', outdated: 'Outdated',
  unable_to_verify: 'Unable to verify', not_applicable: 'Not applicable',
};
const CONFIDENCE_NOTE = 'high / medium / low / none';
const DRAFT_SUBTYPES = new Set(['bill', 'draft']);
const PRE_ADOPTION = new Set(Object.entries(LEGAL_STATUSES).filter(([, v]) => v.group === 'pre').map(([k]) => k));
const typeLabel = (kind: string, subtype: string | null) => (subtype ? (SUBTYPES as Record<string, Record<string, string>>)[kind]?.[subtype] ?? subtype : null);
const statusLabel = (kind: string, status: string | null) => (status ? (statusesFor(kind as Kind) as Record<string, string>)[status] ?? status : null);
const hashOf = (o: unknown) => crypto.createHash('sha256').update(JSON.stringify(o)).digest('hex').slice(0, 16);

// ---------------------------------------------------------------- column definitions (also the data dictionary)
export const RECORD_COLS: Column[] = [
  { key: 'id', header: 'id', width: 38, desc: 'Database id (UUID). For a published or internal record: intel_records.id. For a proposal awaiting verification: intel_proposals.id.' },
  { key: 'row_type', header: 'row_type', width: 12, desc: '"record" = a row of the Hub database; "proposal" = a candidate awaiting verification (internal workbook only).' },
  { key: 'publication_state', header: 'publication_state', width: 24, desc: `"published" = verified and public. Anything else is not public; candidates are flagged "${AWAITING}".` },
  { key: 'country_code', header: 'country_code', width: 10, desc: 'ISO 3166-1 alpha-2 code; EU = European Union; empty = international instrument.' },
  { key: 'country', header: 'country', width: 22, desc: 'Country or jurisdiction name.' },
  { key: 'kind', header: 'kind', width: 13, desc: `Record class: ${KINDS.join(', ')}.` },
  { key: 'type', header: 'type', width: 26, desc: 'Record type within its class (label; see Methodology and Codebook).' },
  { key: 'type_code', header: 'type_code', width: 22, desc: 'Record type code as stored in the database (intel_records.subtype).' },
  { key: 'title', header: 'title', width: 60, desc: 'English title (official English title or translation).' },
  { key: 'original_title', header: 'original_title', width: 40, desc: 'Title in the original language, where recorded.' },
  { key: 'status', header: 'status', width: 24, desc: 'Status label. Adoption, entry into force and applicability are different statuses (see Methodology and Codebook).' },
  { key: 'status_code', header: 'status_code', width: 20, desc: 'Status code as stored in the database.' },
  { key: 'ai_relation', header: 'ai_relation', width: 14, desc: 'ai_specific / ai_provisions / indirect; empty = not established.' },
  { key: 'binding', header: 'binding', width: 9, desc: 'yes / no; empty = not established.' },
  { key: 'announced_on', header: 'announced_on', width: 13, desc: 'Date announced (YYYY, YYYY-MM or YYYY-MM-DD, as precise as the evidence allows).' },
  { key: 'introduced_on', header: 'introduced_on', width: 13, desc: 'Date introduced in a legislature.' },
  { key: 'adopted_on', header: 'adopted_on', width: 13, desc: 'Date adopted.' },
  { key: 'published_on', header: 'published_on', width: 13, desc: 'Date of official publication.' },
  { key: 'in_force_on', header: 'in_force_on', width: 13, desc: 'Date of entry into force.' },
  { key: 'applicable_on', header: 'applicable_on', width: 13, desc: 'Date from which obligations apply.' },
  { key: 'institution', header: 'institution', width: 30, desc: 'Responsible institution, where recorded.' },
  { key: 'scope', header: 'scope', width: 40, desc: 'Scope of the instrument.' },
  { key: 'summary', header: 'summary', width: 70, desc: 'Summary. AI-generated unless edited (analysis_origin).' },
  { key: 'sectors', header: 'sectors', width: 24, desc: 'Sector codes (Hub taxonomy), separated by "; ".' },
  { key: 'themes', header: 'themes', width: 24, desc: 'Theme codes (Hub taxonomy), separated by "; ".' },
  { key: 'tags', header: 'tags', width: 24, desc: 'Free tags, including topic codes of the original research snapshot.' },
  { key: 'official_url', header: 'official_url', width: 50, link: true, desc: 'Address of the official text, where recorded.' },
  { key: 'evidence_grade', header: 'evidence_grade', width: 9, desc: 'Grade of the best source: A official primary … E other secondary (see Methodology and Codebook).' },
  { key: 'confidence', header: 'confidence', width: 11, desc: 'Extraction confidence: high / medium / low. Not a verification result.' },
  { key: 'verification_outcome', header: 'verification_outcome', width: 34, desc: `Latest verification decision, or "${NOT_VERIFIED}".` },
  { key: 'last_verified', header: 'last_verified', width: 13, desc: 'Date of the latest verification decision; empty = never verified.' },
  { key: 'version', header: 'version', width: 8, desc: 'Record version in the database (every change is a new version).' },
  { key: 'updated_at', header: 'updated_at', width: 21, desc: 'Last change of the row (UTC).' },
  { key: 'origin', header: 'origin', width: 30, internal: true, desc: 'Where the row came from: pipeline, editor, migrated, or the research snapshot.' },
  { key: 'review_reasons', header: 'review_reasons', width: 60, internal: true, desc: 'Why a person must review the candidate (internal).' },
  { key: 'reviewer_notes', header: 'reviewer_notes', width: 40, internal: true, desc: 'Reviewer notes and decision notes (internal).' },
];
export const INSTITUTION_COLS: Column[] = [
  { key: 'id', header: 'id', width: 38, desc: 'Database id: intel_institutions.id, intel_developments.id, or intel_proposals.id for a candidate.' },
  { key: 'row_type', header: 'row_type', width: 14, desc: '"institution", "development", or "proposal" (a candidate institution awaiting verification; internal only).' },
  { key: 'publication_state', header: 'publication_state', width: 24, desc: `"published" or, in the internal workbook, the internal state; candidates are flagged "${AWAITING}".` },
  { key: 'country_code', header: 'country_code', width: 10, desc: 'ISO 3166-1 alpha-2 code; empty = international body.' },
  { key: 'country', header: 'country', width: 22, desc: 'Country or jurisdiction name.' },
  { key: 'name', header: 'name_or_headline', width: 60, desc: 'Institution name (English) or development headline.' },
  { key: 'type', header: 'type_or_category', width: 30, desc: 'Institution type or development category (label; see Methodology and Codebook).' },
  { key: 'status', header: 'status', width: 16, desc: 'Institution: active / planned / abolished / unknown. Development: the record status after the event, where recorded.' },
  { key: 'date', header: 'date', width: 13, desc: 'Institution: established on. Development: date of the event (or of publication).' },
  { key: 'mandate', header: 'mandate_or_summary', width: 70, desc: 'Institution mandate, or summary of the development.' },
  { key: 'supervisory_powers', header: 'supervisory_powers', width: 12, desc: 'Institutions: yes / no / unknown (unknown is the default, never "no").' },
  { key: 'enforcement_powers', header: 'enforcement_powers', width: 12, desc: 'Institutions: yes / no / unknown.' },
  { key: 'related_record_id', header: 'related_record_id', width: 38, desc: 'Developments: the record the event concerns, where linked.' },
  { key: 'url', header: 'url', width: 50, link: true, desc: 'Institution website or source of the development.' },
  { key: 'verification_outcome', header: 'verification_outcome', width: 34, desc: `Latest verification decision (for a development: of the record it concerns), or "${NOT_VERIFIED}".` },
  { key: 'last_verified', header: 'last_verified', width: 13, desc: 'Date of that decision; empty = never verified.' },
  { key: 'review_reasons', header: 'review_reasons', width: 60, internal: true, desc: 'Why a person must review the candidate (internal).' },
];
/** The fields of an institution row and of a development row behind each column of "Institutional Developments". */
const INSTITUTION_COL_FIELDS: Record<string, [string | null, string | null]> = {
  name: ['name', 'headline'], type: ['type', 'category'], status: ['status', 'status_after'], date: ['established_on', 'event_on'], mandate: ['mandate', 'summary'],
  supervisory_powers: ['supervisory_powers', null], enforcement_powers: ['enforcement_powers', null], related_record_id: [null, 'record_id'], url: ['website', 'source_url'],
};
export interface LawVisibilitySet { records: Visibility; institutions: Visibility; developments: Visibility }
export const lawWorkbookVisibility = async (db: Db): Promise<LawVisibilitySet> => ({
  records: await computeVisibility(db, LAW_RECORD_FIELDS), institutions: await computeVisibility(db, LAW_INSTITUTION_FIELDS), developments: await computeVisibility(db, LAW_DEVELOPMENT_FIELDS) });
/**
 * The completeness rule on the public workbook's columns (intel/public-fields.ts): a record column is left out when its
 * field is hidden; an "Institutional Developments" column when it is hidden for institutions and for developments.
 * `use` 'structure' (the data dictionary) keeps every column while a table has no published row.
 */
export function publicColumns(table: 'records' | 'institutions', cols: Column[], v: LawVisibilitySet, use: 'data' | 'structure' = 'data'): Column[] {
  const ok = (x: Visibility, f: string | null) => f != null && (use === 'data' ? x.shows(f) : x.lists(f));
  if (table === 'records') return cols.filter((c) => ok(v.records, c.key));
  return cols.filter((c) => { const m = INSTITUTION_COL_FIELDS[c.key]; return !m || ok(v.institutions, m[0]) || ok(v.developments, m[1]); });
}
const IMPLEMENTATION_COLS: Column[] = [
  { key: 'record_id', header: 'record_id', width: 38, desc: 'intel_records.id of the instrument (or intel_proposals.id for a candidate in the internal workbook).' },
  { key: 'country_code', header: 'country_code', width: 10, desc: 'ISO 3166-1 alpha-2 code.' },
  { key: 'record_title', header: 'record_title', width: 55, desc: 'Title of the instrument.' },
  { key: 'row_type', header: 'row_type', width: 16, desc: `"milestone", "implementation" (an implementation update), "target" (a measurable objective), or "${NOT_ASSESSED}".` },
  { key: 'row_id', header: 'row_id', width: 10, desc: 'Id of the milestone, implementation update or target in its table; empty when not assessed.' },
  { key: 'assessment', header: 'assessment', width: 16, desc: `"Assessed" when the database holds at least one implementation row for the instrument, otherwise "${NOT_ASSESSED}". Never a percentage.` },
  { key: 'item_kind', header: 'item_kind', width: 24, desc: 'Kind of milestone or implementation update.' },
  { key: 'item', header: 'item', width: 60, desc: 'Title of the milestone or update, or the target.' },
  { key: 'date', header: 'date', width: 13, desc: 'Due date, date it happened, or deadline.' },
  { key: 'item_status', header: 'item_status', width: 14, desc: 'Milestone: scheduled / met / missed / delayed / cancelled. Target: not_started / in_progress / achieved / missed / unknown.' },
  { key: 'note', header: 'note', width: 50, desc: 'Note, summary or recorded progress (text as recorded; not a score).' },
  { key: 'source_url', header: 'source_url', width: 50, link: true, desc: 'Source of the row.' },
];
const SOURCE_COLS: Column[] = [
  { key: 'id', header: 'id', width: 30, desc: 'Source id (news_sources.id).' },
  { key: 'name', header: 'name', width: 45, desc: 'Name of the source.' },
  { key: 'homepage', header: 'homepage', width: 45, link: true, desc: 'Home page.' },
  { key: 'country_code', header: 'country_code', width: 10, desc: 'Country the source belongs to; empty = international or several.' },
  { key: 'category', header: 'category', width: 14, desc: 'Registry category (government, regulator, parliament, media, search …).' },
  { key: 'grade', header: 'grade', width: 7, desc: 'Source grade A–E (see Methodology and Codebook). Not the same as factual certainty.' },
  { key: 'role', header: 'role', width: 16, desc: 'Role found by country discovery (parliament, ministry, regulator, newspaper, search_policy …), where set.' },
  { key: 'crawl_method', header: 'crawl_method', width: 14, desc: 'How the source is read (feed, sitemap, html_listing, search …).' },
  { key: 'frequency_hours', header: 'frequency_hours', width: 10, desc: 'How often the source is read, in hours.' },
  { key: 'active', header: 'active', width: 8, desc: 'yes = monitored now.' },
  { key: 'robots_status', header: 'robots_status', width: 13, desc: 'Result of the last robots.txt check (allowed, disallowed, unknown …). A disallowed source is not read.' },
  { key: 'last_checked', header: 'last_checked', width: 21, desc: 'Last attempt to read the source (UTC); empty = never.' },
  { key: 'last_success', header: 'last_success', width: 21, desc: 'Last successful read (UTC); empty = never.' },
  { key: 'last_status', header: 'last_status', width: 14, desc: 'Result of the last attempt.' },
  { key: 'crawls', header: 'crawls', width: 8, desc: 'Number of crawls by the Hub.' },
  { key: 'failures', header: 'failures', width: 8, desc: 'Number of failed crawls.' },
  { key: 'last_error', header: 'last_error', width: 40, internal: true, desc: 'Last error message (internal).' },
  { key: 'notes', header: 'notes', width: 40, internal: true, desc: 'Editor notes on the source (internal).' },
];
const VERIFICATION_COLS: Column[] = [
  { key: 'subject_id', header: 'subject_id', width: 38, desc: 'Id of the record, institution or (internal) proposal the decision is about.' },
  { key: 'subject_type', header: 'subject_type', width: 12, desc: 'record / institution / proposal.' },
  { key: 'country_code', header: 'country_code', width: 10, desc: 'ISO 3166-1 alpha-2 code.' },
  { key: 'title', header: 'title', width: 55, desc: 'Title or name of the subject.' },
  { key: 'outcome', header: 'outcome', width: 22, desc: `Outcome code of the latest decision (${Object.keys(OUTCOMES).join(', ')}), or "${NOT_VERIFIED}".` },
  { key: 'outcome_label', header: 'outcome_label', width: 40, desc: 'Outcome in words.' },
  { key: 'confidence_existence', header: 'confidence_existence', width: 12, desc: `Confidence that the instrument exists: ${CONFIDENCE_NOTE}. Empty when not yet verified.` },
  { key: 'confidence_status', header: 'confidence_status', width: 12, desc: `Confidence that the recorded legal status is current: ${CONFIDENCE_NOTE}.` },
  { key: 'confidence_implementation', header: 'confidence_implementation', width: 14, desc: `Confidence that implementation is as described: ${CONFIDENCE_NOTE} / not_assessed.` },
  { key: 'last_verified', header: 'last_verified', width: 21, desc: 'When the latest decision was made (UTC).' },
  { key: 'supporting_source', header: 'supporting_source', width: 50, link: true, desc: 'A source that was actually retrieved and supports the record; empty when none does.' },
  { key: 'sources_checked', header: 'sources_checked', width: 9, desc: 'Number of source checks the decision rests on.' },
  { key: 'unresolved_fields', header: 'unresolved_fields', width: 30, desc: 'Fields the sources did not settle.' },
  { key: 'needs_human_review', header: 'needs_human_review', width: 10, desc: 'yes = a person still has to look at the decision.' },
  { key: 'decided_by', header: 'decided_by', width: 20, desc: 'Engine version or reviewer.' },
  { key: 'run_id', header: 'run_id', width: 38, desc: 'The verification run the decision belongs to (intel_verification_runs.id).' },
  { key: 'summary', header: 'summary', width: 60, internal: true, desc: 'Summary of the decision (internal).' },
];
const CHANGE_COLS: Column[] = [
  { key: 'change', header: 'change', width: 12, desc: '"new", "changed" or "superseded".' },
  { key: 'subject_type', header: 'subject_type', width: 12, desc: 'record / proposal / document / relationship.' },
  { key: 'id', header: 'id', width: 38, desc: 'Database id of the subject.' },
  { key: 'country_code', header: 'country_code', width: 10, desc: 'ISO 3166-1 alpha-2 code.' },
  { key: 'title', header: 'title', width: 60, desc: 'Title of the subject.' },
  { key: 'detail', header: 'detail', width: 70, desc: 'What changed: changed fields, the new status, or what replaced it.' },
  { key: 'publication_state', header: 'publication_state', width: 24, desc: `"published", or "${AWAITING}" for candidates (internal workbook only).` },
  { key: 'at', header: 'at', width: 21, desc: 'When the change entered the database (UTC).' },
];
const UNVERIFIED_COLS: Column[] = [
  { key: 'id', header: 'id', width: 38, desc: 'Database id (record or, in the internal workbook, proposal).' },
  { key: 'row_type', header: 'row_type', width: 12, desc: 'record / proposal.' },
  { key: 'publication_state', header: 'publication_state', width: 24, desc: `"published", or "${AWAITING}".` },
  { key: 'country_code', header: 'country_code', width: 10, desc: 'ISO 3166-1 alpha-2 code.' },
  { key: 'kind', header: 'kind', width: 13, desc: 'Record class.' },
  { key: 'title', header: 'title', width: 60, desc: 'Title.' },
  { key: 'why_unverified', header: 'why_unverified', width: 50, desc: `"${NOT_VERIFIED}" (no verification decision exists), or the outcome of a decision that did not verify the record.` },
  { key: 'official_url', header: 'official_url', width: 50, link: true, desc: 'Address of the official text, where recorded.' },
  { key: 'review_reasons', header: 'review_reasons', width: 60, internal: true, desc: 'Why a person must review the candidate (internal).' },
];
const COUNTRY_COLS: Column[] = [
  { key: 'country_code', header: 'country_code', width: 10, desc: 'ISO 3166-1 alpha-2 code (EU = European Union, INT = international).' },
  { key: 'country', header: 'country', width: 26, desc: 'Name.' },
  { key: 'region', header: 'region', width: 18, desc: 'Region.' },
  { key: 'records', header: 'records', width: 9, desc: 'Records in this workbook for the country (public workbook: published records).' },
  { key: 'legislation', header: 'legislation_and_regulations', width: 12, desc: 'Rows in "Legislation and Regulations".' },
  { key: 'drafts', header: 'draft_legislation', width: 10, desc: 'Rows in "Draft Legislation".' },
  { key: 'strategies', header: 'ai_strategies', width: 10, desc: 'Rows in "AI Strategies".' },
  { key: 'institutions', header: 'institutions', width: 10, desc: 'Institutions in this workbook.' },
  { key: 'sources', header: 'sources_monitored', width: 10, desc: 'Active sources in the registry linked to the country.' },
  { key: 'verified', header: 'records_verified', width: 10, desc: 'Records whose latest decision is verified_primary or verified_multiple.' },
  { key: 'not_verified', header: 'records_not_verified', width: 10, desc: 'records − records_verified (not yet verified, or a decision that did not verify).' },
  { key: 'awaiting', header: 'awaiting_verification', width: 10, internal: true, desc: 'Candidates awaiting verification (internal).' },
  { key: 'findings', header: 'recorded_findings', width: 50, desc: 'What research found where nothing is recorded (dimension: finding). "No information found" says nothing about whether regulation exists.' },
  { key: 'note', header: 'research_note', width: 50, desc: 'Coverage limitations, written by editors.' },
];
const METHOD_COLS: Column[] = [
  { key: 'section', header: 'section', width: 34, desc: 'Which vocabulary the row belongs to: a Hub taxonomy list, or the codebook of the original research snapshot.' },
  { key: 'group', header: 'sheet_or_group', width: 26, desc: 'Hub: the list. Original codebook: sheet and category of the variable.' },
  { key: 'term', header: 'variable_or_code', width: 30, desc: 'The code as stored, or the original variable name.' },
  { key: 'label', header: 'label', width: 34, desc: 'Label shown to readers.' },
  { key: 'definition', header: 'definition', width: 80, desc: 'Definition.' },
  { key: 'values', header: 'values', width: 40, desc: 'Allowed values (original codebook).' },
  { key: 'coding_rule', header: 'coding_rule', width: 60, desc: 'Coding rule (original codebook).' },
  { key: 'why', header: 'why', width: 40, desc: 'Why the variable is coded (original codebook).' },
  { key: 'reference', header: 'reference', width: 30, desc: 'Reference.' },
  { key: 'reference_url', header: 'reference_url', width: 40, link: true, desc: 'Address of the reference.' },
];

// ---------------------------------------------------------------- loading
async function latestDecisions(db: Db) {
  const rows = (await db.query<any>(`SELECT DISTINCT ON (coalesce(v.record_id, v.proposal_id, v.institution_id)) coalesce(v.record_id, v.proposal_id, v.institution_id)::text AS subject_id,
      v.outcome, v.confidence_existence, v.confidence_status, v.confidence_implementation, v.check_ids, v.unresolved_fields, v.summary, v.needs_human_review, v.decided_by, v.created_at, v.run_id::text AS run_id,
      (SELECT coalesce(k.final_url, k.url) FROM intel_source_checks k WHERE k.id = ANY(v.check_ids) AND k.outcome IN ('supports','partly_supports') ORDER BY k.source_tier NULLS LAST, k.id LIMIT 1) AS supporting_source
    FROM intel_record_verifications v ORDER BY coalesce(v.record_id, v.proposal_id, v.institution_id), v.created_at DESC, v.id DESC`)).rows;
  return new Map<string, any>(rows.map((r) => [r.subject_id, r]));
}

function loadCodebook(dir = ORIGINAL_DIR): any[] {
  try { const j = JSON.parse(fs.readFileSync(path.join(dir, 'codebook.json'), 'utf8')); return Array.isArray(j) ? j : []; } catch { return []; }
}

function methodologyRows(codebook: any[]) {
  const rows: Record<string, unknown>[] = [];
  const add = (section: string, group: string, term: string, label: string, definition = '') => rows.push({ section, group, term, label, definition });
  for (const k of KINDS) for (const [code, label] of Object.entries(SUBTYPES[k])) add('Hub taxonomy', `Record type (${k})`, code, label);
  for (const [code, v] of Object.entries(LEGAL_STATUSES)) add('Hub taxonomy', 'Legal status', code, v.label, v.definition);
  for (const [code, label] of Object.entries(POLICY_STATUSES)) add('Hub taxonomy', 'Policy status', code, label);
  for (const [code, label] of Object.entries(CONSULTATION_STATUSES)) add('Hub taxonomy', 'Consultation status', code, label);
  for (const [code, label] of Object.entries(CASE_STATUSES)) add('Hub taxonomy', 'Case status', code, label);
  for (const [code, label] of Object.entries(AGREEMENT_STATUSES)) add('Hub taxonomy', 'Agreement status', code, label);
  for (const [code, label] of Object.entries(INSTITUTION_TYPES)) add('Hub taxonomy', 'Institution type', code, label);
  for (const [code, label] of Object.entries(DEVELOPMENT_CATEGORIES)) add('Hub taxonomy', 'Development category', code, label);
  for (const [code, name] of SECTORS) add('Hub taxonomy', 'Sector', code, name);
  for (const [code, name, description] of THEMES) add('Hub taxonomy', 'Theme', code, name, description);
  for (const [code, v] of Object.entries(GRADES)) add('Hub taxonomy', 'Source grade', code, v.label, v.definition);
  for (const [code, v] of Object.entries(FINDINGS)) add('Hub taxonomy', 'Finding (when nothing is recorded)', code, v.label, v.definition);
  for (const [code, label] of Object.entries(DIMENSIONS)) add('Hub taxonomy', 'Finding dimension', code, label);
  for (const [code, label] of Object.entries(CRAWL_METHODS)) add('Hub taxonomy', 'Crawl method', code, label);
  for (const [code, label] of Object.entries(OUTCOMES)) add('Verification', 'Verification outcome', code, label, code.startsWith('verified') ? 'Requires at least one source that was actually retrieved and supports the record.' : '');
  add('Verification', 'Verification outcome', NOT_VERIFIED, 'Not yet verified', 'No verification decision exists for the row. This is not a negative result.');
  add('Verification', 'Confidence', 'confidence_existence', 'Existence', 'Confidence that the instrument exists (high / medium / low / none).');
  add('Verification', 'Confidence', 'confidence_status', 'Legal status', 'Confidence that the recorded legal status is current (high / medium / low / none).');
  add('Verification', 'Confidence', 'confidence_implementation', 'Implementation', 'Confidence that implementation is as described (high / medium / low / none / not_assessed).');
  add('Publication', 'Publication state', 'published', 'Published', 'Verified by a person, or by an automatic rule an administrator switched on, and public.');
  add('Publication', 'Publication state', AWAITING, 'Awaiting verification', 'A candidate found by monitoring or imported from the research snapshot. Not verified, not public; internal workbook only.');
  add('Implementation', 'Assessment', NOT_ASSESSED, NOT_ASSESSED, 'The database holds no milestone, implementation update or target for the instrument. Implementation is never expressed as a percentage.');
  for (const c of codebook) rows.push({ section: `Original research snapshot codebook (${ORIGINAL_VERSION})`, group: [c.sheet, c.category].filter(Boolean).join(' · '), term: c.variable, label: '', definition: c.definition,
    values: c.values, coding_rule: c.coding_rule, why: c.why, reference: c.reference, reference_url: c.reference_url });
  return rows;
}

/** Read the database into the sheets of one workbook. `run` selects the window of the "Monthly Changes" sheet. */
export async function buildDataset(db: Db, opts: { scope: Scope; run?: RunRef | null; datasetVersion?: string; now?: Date; codebookDir?: string }): Promise<Dataset> {
  const internal = opts.scope === 'internal';
  const extractedAt = opts.now ?? new Date();
  const run = opts.run ?? null;
  const cols = (c: Column[]) => c.filter((x) => internal || !x.internal);
  // Public scope: the completeness rule leaves out the record and institution columns filled for too few published rows.
  const vis = internal ? null : await lawWorkbookVisibility(db);
  const publicCols = (table: 'records' | 'institutions', c: Column[]) => (vis ? publicColumns(table, cols(c), vis) : cols(c));
  const decisions = await latestDecisions(db);
  const outcomeOf = (id: string) => decisions.get(id)?.outcome ?? NOT_VERIFIED;
  const verifiedAt = (id: string, fallback?: unknown) => day(decisions.get(id)?.created_at ?? fallback);
  const names = new Map((await db.query<{ code: string; name: string }>(`SELECT code, name FROM countries`)).rows.map((c) => [c.code, c.name]));

  // ---- records (and, internally, candidate records)
  const recs = (await db.query<any>(`SELECT r.*, i.name AS institution_name FROM intel_records r LEFT JOIN intel_institutions i ON i.id = r.institution_id
    WHERE r.deleted_at IS NULL AND r.merged_into IS NULL AND ${internal ? `r.state NOT IN ('rejected')` : `r.state = 'published'`} ORDER BY r.country NULLS LAST, r.kind, r.title`)).rows;
  const props = internal ? (await db.query<any>(`SELECT * FROM intel_proposals WHERE status IN ('pending','needs_research') ORDER BY country NULLS LAST, kind, title`)).rows : [];
  const reasons = (p: any) => (p.review_reasons ?? []).join(' | ');
  // The public workbook states "binding" as the record pages do: never for a draft or a withdrawn proposal (classify.ts).
  const bindingOf = (r: any) => { const v = internal ? r.binding : publicBinding(r).binding; return v == null ? null : v ? 'yes' : 'no'; };
  const recordRows: Record<string, any>[] = recs.map((r) => ({
    id: r.id, row_type: 'record', publication_state: r.state === 'published' ? 'published' : r.state === 'awaiting_verification' ? AWAITING : r.state, country_code: r.country, country: names.get(r.country) ?? (r.country ? r.country : 'International'),
    kind: r.kind, type: typeLabel(r.kind, r.subtype), type_code: r.subtype, title: r.title, original_title: r.original_title, status: statusLabel(r.kind, r.status), status_code: r.status, ai_relation: r.ai_relation,
    binding: bindingOf(r), announced_on: r.announced_on, introduced_on: r.introduced_on, adopted_on: r.adopted_on, published_on: r.published_on, in_force_on: r.in_force_on, applicable_on: r.applicable_on,
    institution: r.institution_name, scope: r.scope, summary: r.summary, sectors: r.sectors, themes: r.themes, tags: r.tags, official_url: r.official_url, evidence_grade: r.evidence_grade, confidence: r.confidence,
    verification_outcome: outcomeOf(r.id), last_verified: verifiedAt(r.id), version: r.version, updated_at: iso(r.updated_at), origin: r.origin, review_reasons: null, reviewer_notes: r.verified_by ? `Published by ${r.verified_by}` : null,
  }));
  for (const p of props.filter((x) => x.target_type === 'record' && x.action === 'create')) {
    const f = p.fields ?? {};
    recordRows.push({
      id: p.id, row_type: 'proposal', publication_state: AWAITING, country_code: p.country, country: names.get(p.country) ?? (p.country ? p.country : 'International'), kind: f.kind ?? p.kind, type: typeLabel(f.kind ?? p.kind, f.subtype ?? null), type_code: f.subtype ?? null,
      title: f.title ?? p.title, original_title: f.original_title ?? null, status: statusLabel(f.kind ?? p.kind, f.status ?? null), status_code: f.status ?? null, ai_relation: f.ai_relation ?? null,
      binding: f.binding == null ? null : f.binding ? 'yes' : 'no', announced_on: f.announced_on ?? null, introduced_on: f.introduced_on ?? null, adopted_on: f.adopted_on ?? null, published_on: f.published_on ?? null,
      in_force_on: f.in_force_on ?? null, applicable_on: f.applicable_on ?? null, institution: null, scope: f.scope ?? null, summary: f.summary ?? null, sectors: f.sectors ?? [], themes: f.themes ?? [], tags: f.tags ?? [],
      official_url: f.official_url ?? null, evidence_grade: null, confidence: p.confidence, verification_outcome: outcomeOf(p.id), last_verified: verifiedAt(p.id), version: null, updated_at: iso(p.created_at),
      origin: p.extras?.snapshot ? `research snapshot ${p.extras.snapshot.id}` : p.auto ? 'pipeline (automatic)' : 'pipeline', review_reasons: reasons(p), reviewer_notes: [p.status === 'needs_research' ? 'Marked: needs research' : null, p.decision_note].filter(Boolean).join(' | ') || null,
    });
  }
  const isDraft = (r: Record<string, any>) => r.kind === 'legal' && (DRAFT_SUBTYPES.has(r.type_code) || PRE_ADOPTION.has(r.status_code));
  const strategies = recordRows.filter((r) => r.kind === 'policy');
  const drafts = recordRows.filter(isDraft);
  const legislation = recordRows.filter((r) => r.kind === 'legal' && !isDraft(r));

  // ---- institutions and developments
  const insts = (await db.query<any>(`SELECT * FROM intel_institutions WHERE deleted_at IS NULL AND ${internal ? `state NOT IN ('rejected')` : `state = 'published'`} ORDER BY country NULLS LAST, name`)).rows;
  const devs = (await db.query<any>(`SELECT * FROM ${internal ? `intel_developments WHERE state NOT IN ('rejected')` : 'intel_public_developments'} ORDER BY coalesce(event_on, published_on) DESC NULLS LAST, created_at DESC`)).rows;
  const pubState = (s: string) => (s === 'published' ? 'published' : s === 'awaiting_verification' ? AWAITING : s);
  const instRows: Record<string, any>[] = insts.map((i) => ({ id: i.id, row_type: 'institution', publication_state: pubState(i.state), country_code: i.country, country: names.get(i.country) ?? (i.country ?? 'International'), name: i.name,
    type: INSTITUTION_TYPES[i.type] ?? i.type, status: i.status, date: i.established_on, mandate: i.mandate, supervisory_powers: i.supervisory_powers, enforcement_powers: i.enforcement_powers, related_record_id: null, url: i.website,
    verification_outcome: outcomeOf(i.id), last_verified: verifiedAt(i.id), review_reasons: null }));
  for (const p of props.filter((x) => x.target_type === 'institution' && x.action === 'create')) {
    const f = p.fields ?? {};
    instRows.push({ id: p.id, row_type: 'proposal', publication_state: AWAITING, country_code: p.country, country: names.get(p.country) ?? (p.country ?? 'International'), name: f.name ?? p.title, type: INSTITUTION_TYPES[f.type] ?? f.type ?? null,
      status: f.status ?? null, date: f.established_on ?? null, mandate: f.mandate ?? null, supervisory_powers: f.supervisory_powers ?? 'unknown', enforcement_powers: f.enforcement_powers ?? 'unknown', related_record_id: null, url: f.website ?? null,
      verification_outcome: outcomeOf(p.id), last_verified: verifiedAt(p.id), review_reasons: reasons(p) });
  }
  const institutionCount = instRows.length;
  for (const d of devs) instRows.push({ id: d.id, row_type: 'development', publication_state: pubState(d.state), country_code: d.country, country: names.get(d.country) ?? (d.country ?? 'International'), name: d.headline,
    type: DEVELOPMENT_CATEGORIES[d.category] ?? d.category, status: d.status_after, date: d.event_on ?? d.published_on, mandate: d.summary, supervisory_powers: null, enforcement_powers: null, related_record_id: d.record_id, url: d.source_url,
    verification_outcome: d.record_id ? outcomeOf(d.record_id) : NOT_VERIFIED, last_verified: d.record_id ? verifiedAt(d.record_id) : null, review_reasons: null });

  // ---- implementation progress: the rows that exist; where none, "Not assessed"
  const recordIds = new Set(recs.map((r) => r.id));
  const st = internal ? `<> 'rejected'` : `= 'published'`;
  const milestones = (await db.query<any>(`SELECT * FROM intel_milestones WHERE record_id IS NOT NULL AND state ${st} ORDER BY due_on`)).rows.filter((m) => recordIds.has(m.record_id));
  const updates = (await db.query<any>(`SELECT * FROM intel_implementation WHERE state ${st} ORDER BY happened_on NULLS LAST`)).rows.filter((m) => recordIds.has(m.record_id));
  const targets = (await db.query<any>(`SELECT * FROM intel_targets ORDER BY id`)).rows.filter((m) => recordIds.has(m.record_id));
  const byRecord = new Map<string, Record<string, unknown>[]>();
  const push = (rid: string, row: Record<string, unknown>) => { if (!byRecord.has(rid)) byRecord.set(rid, []); byRecord.get(rid)!.push(row); };
  for (const m of milestones) push(m.record_id, { row_type: 'milestone', row_id: m.id, assessment: 'Assessed', item_kind: m.kind, item: m.title, date: m.due_on, item_status: m.status, note: m.note, source_url: m.source_url });
  for (const u of updates) push(u.record_id, { row_type: 'implementation', row_id: u.id, assessment: 'Assessed', item_kind: u.kind, item: u.title, date: u.happened_on, item_status: null, note: u.summary, source_url: u.source_url });
  for (const t of targets) push(t.record_id, { row_type: 'target', row_id: t.id, assessment: 'Assessed', item_kind: t.indicator, item: t.target, date: t.deadline, item_status: t.status, note: t.progress, source_url: t.source_url });
  const implRows: Record<string, unknown>[] = [];
  for (const r of recordRows.filter((x) => x.kind === 'legal' || x.kind === 'policy')) {
    const head = { record_id: r.id, country_code: r.country_code, record_title: r.title };
    const items = byRecord.get(r.id);
    if (items?.length) for (const it of items) implRows.push({ ...head, ...it });
    else implRows.push({ ...head, row_type: NOT_ASSESSED, row_id: null, assessment: NOT_ASSESSED, item_kind: null, item: null, date: null, item_status: null, note: null, source_url: null });
  }

  // ---- source registry
  const sources = (await db.query<any>(`SELECT id, name, homepage, country, category, grade, discovery_role, crawl_method, frequency_hours, active, robots_status, last_fetched_at, last_success_at, last_status, last_error, hub_crawls, hub_failures, notes
    FROM news_sources WHERE hub AND deleted_at IS NULL ORDER BY country NULLS FIRST, priority, name`)).rows;
  const sourceRows = sources.map((s) => ({ id: s.id, name: s.name, homepage: s.homepage, country_code: s.country, category: s.category, grade: s.grade, role: s.discovery_role, crawl_method: s.crawl_method, frequency_hours: s.frequency_hours,
    active: s.active ? 'yes' : 'no', robots_status: s.robots_status, last_checked: iso(s.last_fetched_at), last_success: iso(s.last_success_at), last_status: s.last_status, crawls: s.hub_crawls, failures: s.hub_failures, last_error: s.last_error, notes: s.notes }));

  // ---- verification results (latest decision per row), unverified rows, coverage
  const verificationRows: Record<string, unknown>[] = [];
  const subject = (id: string, type: string, cc: string | null, title: string) => {
    const d = decisions.get(id);
    verificationRows.push(d ? { subject_id: id, subject_type: type, country_code: cc, title, outcome: d.outcome, outcome_label: OUTCOMES[d.outcome] ?? d.outcome, confidence_existence: d.confidence_existence, confidence_status: d.confidence_status,
      confidence_implementation: d.confidence_implementation, last_verified: iso(d.created_at), supporting_source: d.supporting_source, sources_checked: (d.check_ids ?? []).length, unresolved_fields: d.unresolved_fields,
      needs_human_review: d.needs_human_review ? 'yes' : 'no', decided_by: d.decided_by, run_id: d.run_id, summary: d.summary }
      : { subject_id: id, subject_type: type, country_code: cc, title, outcome: NOT_VERIFIED, outcome_label: 'Not yet verified', sources_checked: 0 });
  };
  for (const r of recordRows) subject(r.id, r.row_type, r.country_code, r.title);
  for (const i of instRows.filter((x) => x.row_type !== 'development')) subject(i.id, i.row_type === 'proposal' ? 'proposal' : 'institution', i.country_code, i.name);
  const VERIFIED = new Set(['verified_primary', 'verified_multiple']);
  const unverifiedRows = recordRows.filter((r) => !VERIFIED.has(r.verification_outcome)).map((r) => ({ id: r.id, row_type: r.row_type, publication_state: r.publication_state, country_code: r.country_code, kind: r.kind, title: r.title,
    why_unverified: r.verification_outcome === NOT_VERIFIED ? NOT_VERIFIED : OUTCOMES[r.verification_outcome] ?? r.verification_outcome, official_url: r.official_url, review_reasons: r.review_reasons }));
  const coverage: Coverage = { denominator: recordRows.length, assessed: 0, not_yet_verified: 0, verified: 0, verified_primary: 0, verified_multiple: 0, partially_verified: 0, secondary_only: 0, access_blocked: 0, broken_link: 0,
    contradicted: 0, outdated: 0, unable_to_verify: 0, not_applicable: 0 };
  for (const r of recordRows) {
    const o = r.verification_outcome as string;
    if (o === NOT_VERIFIED) { coverage.not_yet_verified++; continue; }
    coverage.assessed++;
    if (o in coverage) (coverage as unknown as Record<string, number>)[o]!++;
    if (VERIFIED.has(o)) coverage.verified++;
  }

  // ---- monthly changes (for the run's window)
  const changeRows: Record<string, unknown>[] = [];
  if (run?.started_at) {
    const from = new Date(run.started_at as string).toISOString(), to = new Date((run.finished_at as string) ?? extractedAt).toISOString();
    const w = [from, to];
    if (internal) {
      for (const p of (await db.query<any>(`SELECT id, target_type, action, target_id, country, title, status, created_at, fields FROM intel_proposals WHERE created_at >= $1 AND created_at <= $2 ORDER BY created_at`, w)).rows)
        changeRows.push({ change: p.action === 'create' ? 'new' : 'changed', subject_type: 'proposal', id: p.id, country_code: p.country, title: p.title,
          detail: p.action === 'create' ? `New candidate ${p.target_type}` : `Proposed update to ${p.target_type} ${p.target_id}: ${Object.keys(p.fields ?? {}).join(', ')}`, publication_state: p.status === 'approved' ? 'approved' : AWAITING, at: iso(p.created_at) });
      for (const d of (await db.query<any>(`SELECT id, country, coalesce(title_en, title, url) AS title, url, changed_at FROM intel_documents WHERE changed_at >= $1 AND changed_at <= $2 ORDER BY changed_at`, w)).rows)
        changeRows.push({ change: 'changed', subject_type: 'document', id: d.id, country_code: d.country, title: d.title, detail: `The text of a monitored document changed: ${d.url}`, publication_state: 'internal', at: iso(d.changed_at) });
      for (const p of (await db.query<any>(`SELECT id, country, title, decided_at FROM intel_proposals WHERE status = 'superseded' AND decided_at >= $1 AND decided_at <= $2`, w)).rows)
        changeRows.push({ change: 'superseded', subject_type: 'proposal', id: p.id, country_code: p.country, title: p.title, detail: 'Candidate superseded by a newer one', publication_state: 'superseded', at: iso(p.decided_at) });
    }
    const pub = internal ? '' : `AND r.state = 'published'`;
    for (const r of (await db.query<any>(`SELECT r.id, r.country, r.title, r.state, r.published_at, r.created_at FROM intel_records r WHERE r.deleted_at IS NULL ${pub}
        AND coalesce(r.published_at, r.created_at) >= $1 AND coalesce(r.published_at, r.created_at) <= $2 ORDER BY 5`, w)).rows)
      changeRows.push({ change: 'new', subject_type: 'record', id: r.id, country_code: r.country, title: r.title, detail: r.state === 'published' ? 'Record published' : 'Record created', publication_state: pubState(r.state), at: iso(r.published_at ?? r.created_at) });
    for (const v of (await db.query<any>(`SELECT v.record_id, v.version, v.changes, v.reason, v.at, r.country, r.title, r.state FROM intel_record_versions v JOIN intel_records r ON r.id = v.record_id
        WHERE v.version > 1 AND v.at >= $1 AND v.at <= $2 AND r.deleted_at IS NULL ${pub} ORDER BY v.at`, w)).rows) {
      const ch = Array.isArray(v.changes) ? v.changes : [];
      const status = ch.find((c: any) => c.field === 'status');
      changeRows.push({ change: 'changed', subject_type: 'record', id: v.record_id, country_code: v.country, title: v.title,
        detail: `Version ${v.version}: ${status ? `status ${status.from ?? '(empty)'} → ${status.to ?? '(empty)'}; ` : ''}fields changed: ${ch.map((c: any) => c.field).join(', ') || '(none listed)'}${v.reason ? ` (${v.reason})` : ''}`,
        publication_state: pubState(v.state), at: iso(v.at) });
    }
    for (const l of (await db.query<any>(`SELECT l.id, l.type, l.created_at, l.to_id, o.title AS old_title, o.country, o.state, n.title AS new_title, l.from_id FROM intel_relationships l JOIN intel_records o ON o.id = l.to_id JOIN intel_records n ON n.id = l.from_id
        WHERE l.type IN ('replaces','supersedes') AND l.created_at >= $1 AND l.created_at <= $2 ${internal ? '' : `AND o.state = 'published' AND n.state = 'published' AND l.state = 'published'`}`, w)).rows)
      changeRows.push({ change: 'superseded', subject_type: 'record', id: l.to_id, country_code: l.country, title: l.old_title, detail: `${l.type === 'replaces' ? 'Replaced' : 'Superseded'} by ${l.new_title} (${l.from_id})`, publication_state: pubState(l.state), at: iso(l.created_at) });
  }

  // ---- country overview
  const countries = (await db.query<any>(`SELECT c.code, c.name, c.region, c.research_note,
      (SELECT count(DISTINCT s.id)::int FROM news_sources s LEFT JOIN intel_source_countries sc ON sc.source_id = s.id WHERE s.hub AND s.active AND s.deleted_at IS NULL AND (s.country = c.code OR sc.country = c.code)) AS sources
    FROM countries c ORDER BY c.name`)).rows;
  const findings = (await db.query<any>(`SELECT country, dimension, finding FROM intel_findings`)).rows;
  const n = (rows: Record<string, any>[], cc: string) => rows.filter((r) => r.country_code === cc).length;
  const countryRows = countries.map((c) => {
    const mine = recordRows.filter((r) => r.country_code === c.code);
    const verified = mine.filter((r) => VERIFIED.has(r.verification_outcome)).length;
    return { country_code: c.code, country: c.name, region: c.region, records: mine.length, legislation: n(legislation, c.code), drafts: n(drafts, c.code), strategies: n(strategies, c.code),
      institutions: instRows.filter((i) => i.country_code === c.code && i.row_type !== 'development').length, sources: c.sources, verified, not_verified: mine.length - verified,
      awaiting: mine.filter((r) => r.publication_state === AWAITING).length,
      findings: findings.filter((f) => f.country === c.code).map((f) => `${DIMENSIONS[f.dimension] ?? f.dimension}: ${FINDINGS[f.finding]?.label ?? f.finding}`).join(' | ') || null, note: c.research_note };
  });

  const sheets: SheetDef[] = [
    { name: 'Country Overview', about: 'One row per jurisdiction in scope, with counts of the rows in this workbook. A count of 0 means nothing is recorded here, not that nothing exists.', columns: cols(COUNTRY_COLS), rows: countryRows },
    { name: 'Policy and Regulatory Records', about: `All records${internal ? ', including candidates awaiting verification' : ' (published only)'}.`, columns: publicCols('records', RECORD_COLS), rows: recordRows },
    { name: 'AI Strategies', about: 'Records of class "policy": strategies, action plans, guidelines and policy statements.', columns: publicCols('records', RECORD_COLS), rows: strategies },
    { name: 'Legislation and Regulations', about: 'Records of class "legal" that are adopted or later (not bills or drafts).', columns: publicCols('records', RECORD_COLS), rows: legislation },
    { name: 'Draft Legislation', about: 'Records of class "legal" that are bills or drafts, or whose status is before adoption.', columns: publicCols('records', RECORD_COLS), rows: drafts },
    { name: 'Institutional Developments', about: 'Institutions (row_type "institution") and dated developments (row_type "development").', columns: publicCols('institutions', INSTITUTION_COLS), rows: instRows },
    { name: 'Implementation Progress', about: `Milestones, implementation updates and targets that exist in the database. An instrument without any says "${NOT_ASSESSED}". No percentages.`, columns: cols(IMPLEMENTATION_COLS), rows: implRows },
    { name: 'Source Registry', about: 'The sources the Hub monitors, with the result of the last attempt to read each.', columns: cols(SOURCE_COLS), rows: sourceRows },
    { name: 'Verification Results', about: `The latest verification decision per row. "${NOT_VERIFIED}" means no decision exists; it is not a negative result.`, columns: cols(VERIFICATION_COLS), rows: verificationRows },
    { name: 'Monthly Changes', about: run ? `Changes that entered the database during monthly run ${run.period ?? run.id}.` : 'No monthly run was given for this export, so this sheet is empty.', columns: cols(CHANGE_COLS), rows: changeRows },
    { name: 'Unverified Records', about: `Records whose latest decision is not "verified"${internal ? ', and every candidate awaiting verification' : ''}.`, columns: cols(UNVERIFIED_COLS), rows: unverifiedRows },
    { name: 'Methodology and Codebook', about: 'The Hub vocabulary (taxonomy) and the codebook of the original research snapshot, so the original research variables are preserved.', columns: METHOD_COLS, rows: methodologyRows(loadCodebook(opts.codebookDir)) },
  ];
  sheets.push({ name: 'Data Dictionary', about: 'Every column of every sheet.', columns: [
    { key: 'sheet', header: 'sheet', width: 32, desc: 'Sheet name.' }, { key: 'column', header: 'column', width: 28, desc: 'Column header.' }, { key: 'description', header: 'description', width: 120, desc: 'What the column holds.' },
    { key: 'about', header: 'sheet_description', width: 80, desc: 'What the sheet holds.' }], rows: [] });
  sheets[sheets.length - 1]!.rows = sheets.flatMap((s) => s.columns.map((c) => ({ sheet: s.name, column: c.header, description: c.desc, about: s.about })));

  const snapshot: Record<string, string> = {};
  for (const r of recordRows) snapshot[r.id] = hashOf([r.row_type, r.publication_state, r.country_code, r.kind, r.type_code, r.title, r.original_title, r.status_code, r.ai_relation, r.binding, r.announced_on, r.introduced_on, r.adopted_on, r.published_on,
    r.in_force_on, r.applicable_on, r.scope, r.summary, r.sectors, r.themes, r.official_url, r.verification_outcome]);
  for (const i of instRows.filter((x) => x.row_type !== 'development')) snapshot[i.id] = hashOf([i.row_type, i.publication_state, i.country_code, i.name, i.type, i.status, i.date, i.mandate, i.url, i.verification_outcome]);

  const datasetVersion = opts.datasetVersion ?? `${run?.period ?? extractedAt.toISOString().slice(0, 7)}-export`;
  // The file is archived and downloaded later, so the day of access is left for the reader to give.
  const terms = await datasetTerms(db, 'law-and-standards', { facts: { version: datasetVersion, data_as_of: extractedAt.toISOString() }, now: extractedAt, accessed: null });
  return {
    licence: terms.licence,
    scope: opts.scope, datasetVersion, extractedAt, run, methodologyVersion: METHODOLOGY_VERSION, sheets, coverage, snapshot,
    counts: { records: recordRows.length, published_records: recordRows.filter((r) => r.publication_state === 'published').length, awaiting_verification: recordRows.filter((r) => r.publication_state === AWAITING).length,
      strategies: strategies.length, legislation: legislation.length, drafts: drafts.length, institutions: institutionCount, developments: devs.length, implementation_rows: implRows.filter((r) => r.assessment === 'Assessed').length,
      sources: sourceRows.length, countries: countryRows.length, monthly_changes: changeRows.length, unverified: unverifiedRows.length },
    citation: terms.citation?.text ?? `aipolicy Intelligence Hub. Global AI Policy and Regulation Database, dataset version ${datasetVersion}, extracted ${extractedAt.toISOString().slice(0, 10)}. https://aipolicy.ai/intelligence-hub/`,
  };
}

// ---------------------------------------------------------------- writing
/** Text that starts like a formula is stored as text, so a cell can never run as a formula in Excel (as in admin/excel.ts). */
const safe = (v: unknown) => (typeof v === 'string' && /^\s*[=+\-@]/.test(v) ? `'${v}` : v);
const cell = (v: unknown): unknown => (v == null ? null : Array.isArray(v) ? v.join('; ') : v instanceof Date ? v.toISOString() : typeof v === 'object' ? JSON.stringify(v) : typeof v === 'string' ? safe(v.length > 32000 ? `${v.slice(0, 32000)}…` : v) : v);
const pct = (a: number, b: number) => (b ? `${a} of ${b}` : `${a} of 0`);

export function coverLines(d: Dataset): [string, string][] {
  const c = d.coverage;
  return [
    ['Scope of this file', d.scope === 'public' ? 'PUBLIC: published records only.' : `INTERNAL, not for distribution: includes candidates flagged "${AWAITING}", review reasons and reviewer notes.`],
    ['Dataset version', d.datasetVersion],
    ['Extracted (UTC)', d.extractedAt.toISOString().replace('T', ' ').slice(0, 19)],
    ['Monthly run', d.run ? `${d.run.id} (period ${d.run.period ?? 'n/a'})` : 'none (exported outside a monthly run)'],
    ['Methodology version', d.methodologyVersion],
    ['Records in this file', `${d.counts.records} (${d.counts.published_records} published${d.scope === 'internal' ? `, ${d.counts.awaiting_verification} ${AWAITING}` : ''})`],
    ['Of which', `${d.counts.legislation} legislation and regulations · ${d.counts.drafts} draft legislation · ${d.counts.strategies} AI strategies and policies`],
    ['Institutions / developments / sources', `${d.counts.institutions} / ${d.counts.developments} / ${d.counts.sources}`],
    ['Verification coverage', `${pct(c.assessed, c.denominator)} records have a verification decision; ${pct(c.verified, c.denominator)} are verified (${c.verified_primary} against a primary source, ${c.verified_multiple} against several sources); ${pct(c.partially_verified, c.denominator)} partially verified; ${pct(c.not_yet_verified, c.denominator)} ${NOT_VERIFIED}.`],
    ['How to read it', `The denominator is every record in this file. "${NOT_VERIFIED}" means no check has been made yet; it is not a negative result. Implementation is never given as a percentage: an instrument without implementation rows says "${NOT_ASSESSED}".`],
    ['Source', 'This workbook is an export of the Hub database: ids match the database, and the file is regenerated, never edited by hand.'],
    ...(d.licence ? [['Licence', `${d.licence.scope ?? ''} ${d.licence.name} (${d.licence.id}): ${d.licence.url}`.trim()] as [string, string]] : []),
    ['How to cite', d.citation],
  ];
}

export async function workbookBuffer(d: Dataset): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'aipolicy Intelligence Hub';
  wb.created = d.extractedAt;
  const cover = wb.addWorksheet('Cover');
  cover.getColumn(1).width = 34; cover.getColumn(2).width = 120;
  cover.addRow([`Global AI Policy and Regulation Database (${d.scope} workbook)`]).font = { bold: true, size: 15 };
  cover.addRow([]);
  for (const [k, v] of coverLines(d)) { const r = cover.addRow([k, v]); r.getCell(1).font = { bold: true }; r.alignment = { wrapText: true, vertical: 'top' }; }
  cover.addRow([]);
  cover.addRow(['Sheets']).font = { bold: true };
  for (const s of d.sheets) { const r = cover.addRow([s.name, `${s.rows.length} rows. ${s.about}`]); r.alignment = { wrapText: true, vertical: 'top' }; r.getCell(1).value = { text: s.name, hyperlink: `#'${s.name}'!A1` }; r.getCell(1).font = { color: { argb: 'FF1D4ED8' }, underline: true }; }
  for (const s of d.sheets) {
    const ws = wb.addWorksheet(s.name.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = s.columns.map((c) => ({ header: c.header, key: c.key, width: c.width ?? Math.min(40, Math.max(10, c.header.length + 2)) }));
    const links = s.columns.map((c, i) => (c.link ? i + 1 : 0)).filter(Boolean);
    for (const r of s.rows) {
      const row = ws.addRow(Object.fromEntries(s.columns.map((c) => [c.key, cell(r[c.key])])));
      for (const i of links) {
        const v = r[s.columns[i - 1]!.key];
        if (typeof v === 'string' && /^https?:\/\/\S+$/.test(v) && v.length < 2000) { row.getCell(i).value = { text: v, hyperlink: v }; row.getCell(i).font = { color: { argb: 'FF1D4ED8' }, underline: true }; }
      }
    }
    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF161A22' } };
    head.alignment = { vertical: 'middle', wrapText: true };
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: s.columns.length } };
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const CSV_TABLES: Record<string, string> = { 'Policy and Regulatory Records': 'records', 'Institutional Developments': 'institutions-developments', 'Implementation Progress': 'implementation', 'Source Registry': 'sources',
  'Verification Results': 'verification', 'Monthly Changes': 'monthly-changes', 'Country Overview': 'countries' };
const esc = (v: unknown) => { const s = v == null ? '' : String(cell(v) ?? ''); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/** CSV exports of the main tables (UTF-8 with BOM, CRLF; the same columns and ids as the workbook). */
export function csvFiles(d: Dataset): { table: string; sheet: string; rows: number; data: string }[] {
  return d.sheets.filter((s) => CSV_TABLES[s.name]).map((s) => ({ table: CSV_TABLES[s.name]!, sheet: s.name, rows: s.rows.length,
    data: '﻿' + [s.columns.map((c) => esc(c.header)).join(','), ...s.rows.map((r) => s.columns.map((c) => esc(r[c.key])).join(','))].join('\r\n') + '\r\n' }));
}
