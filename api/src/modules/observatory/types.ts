// The observatory scaffold (M3.0; docs/OBSERVATORY-SCAFFOLD.md; migration 066).
//
// An observatory is DEFINED, not programmed: its definition (ObservatoryDef) names its dataset (ds_datasets id), its
// record table, its public id prefix, its fields with their kinds, vocabularies and rules, its source types, its
// dataset-specific checklist items and its public card. From that definition the scaffold gives it:
//   * the common columns (obs_records), sources linked to documents (obs_sources → doc_documents), dated events,
//     related records in other datasets (obs_links), entity mentions (ent_mentions), claims with quotations (ev_claims),
//     separate verification dimensions (ev_verification), versions (rec_versions, pub_events), a review queue
//     (rev_tasks), the search index (search_documents), data-quality rules (qa_issues), the dataset registry row;
//   * the admin API (admin/observatory.ts) and admin screens (admin/src/pages/observatory/*): list with filters,
//     record editor with sources and claims, review and publish with the server-side checklist, history;
//   * the public API (routes/observatory.ts): list with filters, facets and pagination, detail, meta, methodology,
//     CSV and Excel export behind the reader-account download gate.
// The publication rule is the scaffold's, not the observatory's: nothing is public unless a person approved and
// published it (enforced by the database, migration 066), and code without a staff account can only create candidates.
import type { Vocab } from '../quality/validate.js';

export interface VocabEntry { label: string; definition?: string }
export type VocabMap = Record<string, VocabEntry>;

export type FieldKind = 'text' | 'longtext' | 'date' | 'enum' | 'number' | 'currency' | 'url' | 'entity' | 'list' | 'country' | 'countries';

export interface FieldDef {
  name: string;
  label: string;
  kind: FieldKind;
  /** 'common': a column of obs_records; 'specific': a column of the observatory's own table. */
  table: 'common' | 'specific';
  vocab?: VocabMap;
  /** Required for publication (the checklist and data quality); a function for rules that depend on the record. */
  required?: boolean | ((r: Record<string, any>) => boolean);
  /** Shown by the public API (default true). Internal fields are never selected into a public response. */
  public?: boolean;
  /** Offered as a filter of the public list and the admin list (enum, country, date year, entity). */
  filter?: boolean;
  /** Counted as a facet of the public list. */
  facet?: boolean;
  max?: number;
  help?: string;
  /** kind 'entity': the role of the mention, the entity types a person may choose, and the text field that holds the name as the source gives it. */
  entity?: { role: string; types: string[]; nameField: string };
  /** In the CSV and Excel export (default: when public). */
  export?: boolean;
  /** A text quoted from a third-party source whose terms may not allow reproduction (e.g. CC BY-ND, "all rights
   *  reserved"): CSV, Excel and JSON exports carry at most this many characters of it — a short quotation, cut at a word
   *  and marked "…" — and the field's own source address is exported beside it. Unset: exported in full. */
  exportQuote?: number;
  /** A text quoted from the source named in the field `source` (a url field of the same record): when the licence of that
   *  source in the source registry is not an open reuse licence (modules/observatory/licence.ts), the text may have at
   *  most `max` characters — refused on save, a blocking checklist item, a live counter in the admin form. */
  quoteLimit?: { max: number; source: string };
  /** The completeness rule (modules/publishing/field-visibility.ts): 'identity' (always shown: a title, jurisdiction,
   *  status, main link or date of record), a subset the field applies to (SQL over o and x, judged within it), or the
   *  field this one goes with (its basis or source: shown exactly when that field is shown). Default: judged over every
   *  published record; the defaults of observatory/visibility.ts apply first. */
  visibility?: 'identity' | { subset: string; label: string } | { with: string };
}

export interface CheckItem { id: string; ok: boolean; text: string; hint?: string; warn?: boolean; blocking?: boolean }

/** A record as the scaffold loads it: common and specific columns, sources, events, links, claims, mentions. */
export interface FullRecord extends Record<string, any> {
  id: string; dataset: string; record_type: string; state: string; pub_state: string; title: string; summary: string;
  sources: ObsSource[]; events: ObsEvent[]; links: ObsLink[]; claims: ObsClaim[];
}
export interface ObsSource { id?: number; position?: number; url: string; title?: string | null; publisher?: string | null; source_type?: string | null; role?: string | null; date?: string | null;
  language?: string | null; quote?: string | null; supports?: string | null; source_id?: string | null; document_id?: string | null; http_status?: number | null; ok?: boolean | null; last_checked?: string | null; origin?: string | null;
  /** Loaded with the record (read only): the registry's licence of the source and whether it is an open reuse licence. */
  licence?: string | null; licence_open?: boolean }
export interface ObsEvent { date?: string | null; event_type: string; description: string; source_index?: number | null }
export interface ObsLink { id?: number; target_type: string; target_id: string; relation: string; basis: string; document_id?: string | null; state: string; note?: string | null }
export interface ObsClaim { id?: number; field: string; statement?: string | null; quote?: string | null; source_index?: number | null; page?: number | null; section?: string | null; claim_support?: string | null; method?: string }

export interface ObservatoryDef {
  /** ds_datasets id (also the search document type and the reader-download database name). */
  dataset: string;
  /** The observatory's own table (its columns are the 'specific' fields; primary key `id` references obs_records). */
  recordType: string;
  /** Public id prefix: two capital letters (EN, PR, IA, EV, ST, AM, GI). */
  prefix: string;
  label: string;
  plural: string;
  /** Public API root (mounted by app.ts) and the admin path segment. */
  apiPath: string;
  slug: string;
  /** Admin area whose roles open the workspace (admin/auth.ts AREAS). */
  area: string;
  fields: FieldDef[];
  sourceTypes: VocabMap;
  /** Source types that count as official (a court, a regulator, an official register or gazette). */
  officialSourceTypes: string[];
  eventTypes?: VocabMap;
  /** The field whose change is a "status changed" entry in the public list of changes. */
  statusField?: string;
  /** false: no public page shows this record type's summary (an observatory TRACKER record type: its rows show the coded
   *  fields and the source's own words). The checklist then does not ask for a summary (lead decision of 1 Dec 2026: the
   *  summary-length warning is irrelevant there). Every other checklist item, warnings included, stays. Default: shown. */
  publicSummary?: boolean;
  /** Dataset-specific checklist items (added to the scaffold's own). */
  checklist?(r: FullRecord): CheckItem[];
  /** Applied to the merged record before it is written (derived values that follow a rule, e.g. "no finding without a decision"). */
  normalise?(r: Record<string, any>): Record<string, any>;
  /** Words for the search index besides title and summary (names, frameworks, outcome). */
  searchText(r: FullRecord): string;
  /** Public card fields for search results and lists. */
  card(r: FullRecord): Record<string, unknown>;
  /** Default keyword rules for collected items (obs_dataset_sources.keywords overrides per source). */
  keywords: string[];
  /** A published record whose last check is older than this is outdated (data quality). */
  staleAfterDays: number;
  /** Text of the public methodology that the API serves with the vocabularies (wording status stated). */
  methodology: { wording: 'draft' | 'approved';
    /** `wording: 'draft'` on a rule of an approved methodology: a proposed entry awaiting the owner's approval (an approved
     *  sentence is never edited silently; the draft entry stands beside it). */
    rules: { id: string; text: string; wording?: 'draft' }[]; limitations?: string[] };
  /** Public sort keys → SQL over the aliases o (obs_records) and d (the observatory table). */
  sorts?: Record<string, string>;
  /** Extra public filters beyond the enum fields (additive, 1 Dec 2026: the observatories' linking contract). Each value of
   *  `name` (a comma list when `list`) must match `pattern` (else 400); `sql` returns the condition for one value's
   *  placeholder, over the aliases o and x; several values of a list are joined with OR. */
  queryFilters?: { name: string; label: string; pattern: RegExp; list?: boolean; sql: (ph: string) => string }[];
  /** Extra vocabularies for data quality (field → vocabulary) beyond those in `fields`. */
  extraVocab?: Record<string, Vocab>;
}
