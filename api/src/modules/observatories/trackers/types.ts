// The tracker framework of the observatories (owner decision of 1 Dec 2026: an observatory is a monitoring service with its
// OWN sources and OWN trackers; docs/OBSERVATORIES.md §0–§3). A tracker is DEFINED, not programmed: it names the record
// type of the shared scaffold it reads (obs_records + the dataset's own table: nothing is a disconnected database), the
// written scope rule, the fields with their codebooks, the columns shown, the filters, the sorts, the charts and the
// notes the public must read beside it. query.ts turns a definition into SQL; the public API, the admin review list and
// the owner's review preview all read through it. Adding a tracker = a definition here + a collector that creates
// candidates of its record type (recipe: docs/OBSERVATORIES.md §3.4). No AI anywhere; ordering is never a ranking.
import type { VocabMap } from '../../observatory/types.js';
import type { ObservatoryKey } from '../taxonomy.js';

/** SQL aliases: o = obs_records, t = the item table. */
export interface TrackerField {
  key: string; label: string;
  /** SQL expression over o and t (a value, never user input). */
  sql: string;
  kind: 'text' | 'date' | 'enum' | 'enum_list' | 'list' | 'url' | 'number';
  /** Codebook: a map, or [dataset, field] of a registered scaffold definition (read at run time), or 'topics'. */
  codebook?: VocabMap | readonly [string, string] | 'topics';
  /** Shown with the value wherever it appears ("as stated by the developer; not independently verified"). */
  note?: string;
  /** A text column whose value links to the url field named here. */
  link?: string;
}
export interface TrackerFilter { field: string; kind: 'enum' | 'enum_list' | 'values' }
export interface TrackerSort { label: string; sql: string; dir: 'asc' | 'desc' }

export interface ChartSpec {
  id: string; label: string;
  /** The written rule the counts follow (served with the chart; DRAFT). */
  rule: string;
  /** columns: one series per month · stacked: series = an enum field per month · multiples: one small chart per value of
   *  an enum_list field · dots: each item a dot on a time axis, grouped by a field, coloured by an enum field. */
  kind: 'columns' | 'stacked' | 'multiples' | 'dots' | 'bars' | 'matrix' | 'scale' | 'amounts' | 'lines' | 'points';
  tracker: string;
  /** matrix: the field of the columns (enum or enum_list; one column per code of its codebook). Rows = `group`, the cell
   *  shows the items of row × column by their `series` value (step 2, 1 Dec 2026). */
  column?: string;
  /** matrix: per row value only the item(s) with the latest date count (e.g. the current version of a framework). */
  latest?: boolean;
  /** scale: the numeric field placed on a log axis, one row per `group` (a unit), coloured by `series` — never summed.
   *  amounts: the numeric field drawn as one bar per item, one panel per `group` (a currency) — never summed or converted. */
  value?: string;
  /** Field key of the series (stacked: enum; multiples: enum_list; dots: colour enum). */
  series?: string;
  /** dots: the field the rows are grouped by; bars: the field counted (one bar per value; a list field counts each value). */
  group?: string;
  months?: number;
  /** bars: the bars shown (the rest are summed as "Other"); ordered by count, then name — a count of what the tracker holds. */
  top?: number;
  /** matrix: at most this many columns — the values with most items (codebook order kept), the rest in the table (step 2). */
  topColumns?: number;
  /** true: the months the tracker's items cover are computed from the data and served as a note with the chart (a dated
   *  sentence typed into `rule` goes wrong after the next run; methodology audit C8). */
  coverage?: boolean;
  /** A coverage note shown beside the chart (DRAFT; e.g. which jurisdictions are not yet read) (step 2). */
  note?: string;
  /** The chart counts a DATABASE's records: each bar, panel or cell opens the database with that filter (param = the
   *  group's value; columnParam = a matrix column's value; period: the chart's months as from/to). */
  link?: { href: string; label: string; param?: string; columnParam?: string; period?: boolean };
  /** bars, matrix: SQL narrowing the items counted (e.g. only releases with open weights), stated in the rule (step 2). */
  where?: string;
  /** matrix: the column field holds years — every year between the first and the last present one is a column (step 2, §29). */
  years?: boolean;
  /** lines (step 2, §30): every item one series of PUBLISHED values (`column` = periods list field, `value` = values list field),
   *  one panel per `group`, labelled by `series`; `code` = the field that identifies a line (e.g. a geography code).
   *  points: every item one published result (`value`), one panel per `group`, one row per `column` value (name order),
   *  coloured by `series`. Values as published — never estimated, combined or ranked (value-charts.ts). */
  code?: string;
}

/** How a tracker is kept current (owner rule of 1 Dec 2026: "something that can be updated and maintained"). Served
 *  with Sources & method and shown in the admin. DRAFT wording. */
export interface TrackerUpkeep {
  /** monthly_collector: a collector of the monthly cycle proposes candidates · manual_admin: a person enters items in the
   *  admin · collector_and_manual: both (e.g. the collector re-checks every source's words, a person adds new items). */
  path: 'monthly_collector' | 'manual_admin' | 'collector_and_manual';
  /** The sources (registry ids where registered, else names) the tracker is kept from. */
  sources: string[];
  /** Expected review load per month: items to approve and rough minutes. */
  load: { items: string; minutes: number };
  /** What happens when a source breaks (the admin's source health shows it; the page states "last checked"). */
  onBreak: string;
  /** Who maintains it in the admin (role and place). */
  maintainer: string;
  /** Set for a curated, POINT-IN-TIME collection: the date it was compiled and after how many days it is due for
   *  re-compilation. Vocabulary (targets/registry.ts FRESHNESS_VOCABULARY): a target is "stale", a record "possibly
   *  outdated", a point-in-time tracker "due for re-compilation" — the three are never mixed. */
  pointInTime?: { asOf: string; reviewAfterDays: number };
}

/** A question an observatory answers, the outputs (charts, headlines) that answer it and the written method (DRAFT).
 *  Research & Analysis can reuse the computed outputs by these ids. */
export interface KeyQuestion { id: string; question: string; charts: string[]; headlines?: string[]; method: string }

export interface TrackerDef {
  observatory: ObservatoryKey;
  key: string;
  label: string;
  /** DRAFT public description (what the tracker follows and how). */
  description: string;
  /** Item record type on the scaffold: ds_datasets id and the dataset's own table. */
  dataset: string; table: string;
  /** Written scope rule over o and t (SQL; constant), and the same in words. */
  scope?: string; scopeText: string;
  /** 'link' (owner decision of 1 Dec 2026, "databases vs observatories"): the items are a DATABASE's records; the
   *  observatory never lists them — it shows counts and opens the database with the same filter (`database`). */
  view: 'table' | 'calendar' | 'profiles' | 'link';
  /** view 'link': the database that holds the items, its page, and the filter parameters that reproduce this view there. */
  database?: { dataset: string; label: string; href: string; params?: Record<string, string> };
  /** SQL of the item's title and of its date (YYYY[-MM[-DD]] text), and how the date was set. */
  title: string; date: string; dateBasis?: string;
  fields: TrackerField[];
  /** Field keys shown as table columns (in order); the first is the item. */
  columns: string[];
  filters: TrackerFilter[];
  /** Free-text search over these SQL expressions. */
  search: string[];
  sorts: Record<string, TrackerSort>;
  defaultSort: string;
  /** Read beside the tracker (DRAFT): "as stated", "never ranked", "a preprint is not peer-reviewed as such". */
  notes: string[];
  /** Short badges on a row when the SQL is true (e.g. preprint). */
  badges?: { sql: string; label: string; note: string }[];
  /** The tracker's items appear in "What's new this month" with this kind label. */
  feed?: { kind: string; label: string; quote: 'first_source_title' | 'none' | string };
  /** The reader compares up to `max` items side by side on these fields. */
  compare?: { max: number; fields: string[]; note: string };
  /** view 'profiles': one profile per entity (canonical entity, or the name when none), with its items over time. */
  profile?: { entity: string; unnest?: boolean; name: string; country?: string; identifier?: string; itemsLabel: string; note: string };
  /** The evidence class is computed for every item (Knowledge Engine rule) and shown. */
  evidence: true;
  /** A view over a database (migration 355): `table` is a view with tracker-shaped columns; nothing is stored here. */
  fromView?: boolean;
  /** The Target Registry target whose update cycle keeps this tracker current, when it is not `dataset` (a view tracker
   *  over the Provision Matrix threshold values: 'law-thresholds'). The observatory's stale flag follows these targets. */
  target?: string;
  /** SQL of the evidence class where the Knowledge Engine rule over obs_* does not apply (view trackers). */
  evidenceSql?: string;
  /** Written inclusion criteria and relevance threshold (owner rule "no garbage"; DRAFT, served with Sources & method). */
  inclusion?: string[];
  /** How the tracker is kept current (required for trackers added from step 2 on; a test checks it). */
  upkeep?: TrackerUpkeep;
  /** A tracker-specific presentation the site offers above the table (step 2, §29: the risk register's category cards). */
  display?: 'risk_register';
}

/** A headline figure at the top of an observatory page: a number (or a dated item) and the written rule it follows. */
export interface HeadlineSpec {
  id: string; label: string; tracker: string;
  /** count: the tracker's items (optionally `where`) · distinct: distinct values of `field` (a list field: each value) ·
   *  share: items matching `where` out of all · top: the most frequent value of `field` · next: the next item by date from today ·
   *  rising (step 2): the values of an enum_list `field` with more items in the last `months` months than in the `months` before
   *  (a comparison of two counts, never a growth rate or a score). `where` also narrows distinct, top and rising. */
  kind: 'count' | 'distinct' | 'share' | 'top' | 'next' | 'rising';
  where?: string; field?: string;
  /** rising: the length of each of the two periods compared (default 3). */
  months?: number;
  /** SQL narrowing the population itself (numerator and denominator), e.g. the releases of the last 12 months (step 2). */
  scope?: string;
  /** The rule in words (DRAFT), shown under the figure. */
  basis: string;
  /** false: the figure answers a key question only and is not repeated as a tile of "At a glance" (step 2). */
  tile?: boolean;
}

export interface ObservatoryProduct {
  key: ObservatoryKey;
  /** 'active': trackers built (stage 1); 'in_build': its trackers are defined in step 2. */
  stage: 'active' | 'in_build';
  /** One line: what this observatory follows (DRAFT). */
  tagline: string;
  trackers: TrackerDef[];
  charts: ChartSpec[];
  /** Planned trackers while in build (names only; DRAFT). */
  planned: string[];
  /** The developments kinds this observatory's feed shows. */
  feedKinds: string[];
  /** The figures and the chart that open the page ("findings at a glance"). */
  headlines: HeadlineSpec[]; leadChart: string | null;
  /** The databases a reader may want next to it (links and counts only; never their records). */
  related: { dataset: string; label: string; href: string; /** SQL over x (intel_records) narrowing the count of a Law & Standards link (step 2). */ where?: string }[];
  /** The 3–5 questions the observatory answers with its charts and figures (step 2). */
  questions?: KeyQuestion[];
}
