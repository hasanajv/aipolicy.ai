// Duties on the state — the CODEBOOK (S3; docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §3.2; lead decision D3:
// a separate codebook and record type, not matrix questions). Versioned like the matrix codebook.
//
// Package P0 sets the CLOSED LISTS, because the schema (migration 369, and 372 for the lead decisions of the release-1
// content run, api/data/state-duties/release-1/LEAD-DECISIONS.md) already holds them as CHECK constraints and
// test/state-duties-codebook.test.ts keeps the two in step. Package P7 owns this file from here: definitions, the
// inclusion-rule text, codebook versions and `dutyProblems`. All labels are DRAFT (design §7; the owner
// approves before any site copy changes). The words that judge a government (the list in design §3.11, checked by the
// wording test of package P10) are never used for a status, anywhere.
//
// Module rule R1 (scripts/check-boundaries.mjs): this module never imports modules/datasets/law-provisions. It reads the
// lpm_ tables in SQL only.
export const STATE_DUTIES_CODEBOOK_VERSION = 1;

export const DUTY_TYPES = [
  { key: 'authority_designation', label: 'Authority designated', counts: 'Naming or notifying the supervising or enforcing body, contact point or list of bodies.' },
  { key: 'implementing_rules', label: 'Implementing rules adopted', counts: 'Decrees, regulations, delegated or implementing acts, rules the text requires.' },
  { key: 'guidance', label: 'Guidance issued', counts: 'Guidelines, templates, codes or standards the body must issue.' },
  { key: 'sandbox_or_facility', label: 'Sandbox or facility opened', counts: 'A sandbox, testing facility or programme that must be operational.' },
  { key: 'register_or_publication', label: 'Register or list published', counts: 'A public register, database or list the body must publish.' },
  { key: 'report_or_review', label: 'Report or review delivered', counts: 'An evaluation, report or review due to a parliament or the public.' },
  { key: 'institution_setup', label: 'Body established', counts: 'A council, office or committee that must be set up.' },
  { key: 'plan_or_strategy', label: 'Plan adopted', counts: 'A plan or strategy the government must adopt.' },
  { key: 'other', label: 'Other', counts: 'With a note; reviewed at each codebook version.' },
] as const;
export type DutyType = (typeof DUTY_TYPES)[number]['key'];

export const ADDRESSEE_KINDS = ['single_body', 'each_of_group'] as const;
export type AddresseeKind = (typeof ADDRESSEE_KINDS)[number];

/** Deadline kinds. `none_stated` may carry a `recurrence` ("Every [period]; no first date stated"; lead decision 6). */
export const DEADLINE_KINDS = ['absolute', 'relative', 'recurring', 'none_stated'] as const;
export type DeadlineKind = (typeof DEADLINE_KINDS)[number];
export const DEADLINE_ANCHORS = ['entry_into_force', 'publication', 'application', 'other_event'] as const;
export type DeadlineAnchor = (typeof DEADLINE_ANCHORS)[number];

/**
 * Delivery status. `as_reported_by_commission` (lead decision 3): the only evidence is the European Commission's
 * statement; never "done" on that list alone. "Done" without an established date (lead decisions 1–2): status `done` with
 * delivered_on NULL and date basis `not_established` ("Done (date not established)").
 */
export const DELIVERY_STATUSES = [
  { key: 'done', label: 'Done on [date], [source]', needs: 'Official source address, its words, the date and its basis (or the basis "not established").' },
  { key: 'done_after_deadline', label: 'Done on [date], after the deadline of [date], [source]', needs: 'Same, with an ESTABLISHED date after the deadline at the precision of both dates (never a page date).' },
  { key: 'partly', label: 'Partly done: [what], [source]', needs: 'Same, and a note saying which part.' },
  { key: 'as_reported_by_commission', label: 'As reported by the European Commission on [date]: [entry]', needs: 'The Commission page (an EU institution source), its words and the retrieval time.' },
  { key: 'no_official_notice_found', label: 'No official notice found as of [date]', needs: 'The list of places searched on that date: every required place of the unit read with nothing found.' },
  { key: 'not_yet_due', label: 'Not yet due ([deadline])', needs: 'Nothing.' },
  { key: 'not_assessed', label: 'Not yet checked by aipolicy', needs: 'Nothing. Shown, never hidden.' },
] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number]['key'];
/** Statuses that say an official source shows the act (address, words, kind and retrieval time required). */
export const EVIDENCED_STATUSES: readonly DeliveryStatus[] = ['done', 'done_after_deadline', 'partly', 'as_reported_by_commission'];

/** Official sources only (evidence rule): news and law-firm notes are leads for a reviewer, never evidence. */
export const EVIDENCE_KINDS = ['official_gazette', 'government_site', 'regulator_site', 'parliament_record', 'eu_institution'] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];
/** Where a delivery record came from. `ai_research`: researched by an AI model (lead decision 9); approval basis per first release. */
export const DELIVERY_ORIGINS = ['collector', 'person', 'government_response', 'ai_research'] as const;
export type DeliveryOrigin = (typeof DELIVERY_ORIGINS)[number];
export const SEARCH_RESULTS = ['nothing_found', 'possible_notice', 'unreachable'] as const;
export type SearchResult = (typeof SEARCH_RESULTS)[number];
export const DUTY_CHANGE_KINDS = ['first_coding', 'text_change', 'correction', 'codebook_change'] as const;
export const DELIVERY_CHANGE_KINDS = ['first_record', 'status_change', 'as_of_renewal', 'correction'] as const;
export type DutyChangeKind = (typeof DUTY_CHANGE_KINDS)[number];
export type DeliveryChangeKind = (typeof DELIVERY_CHANGE_KINDS)[number];

/** The inclusion rule (design §3.2), DRAFT text for GET /v1/state-duties/codebook. */
export const INCLUSION_RULE = [
  'It uses words of obligation (shall, must, and their equivalents in the text\'s language); "may" is a power and is excluded.',
  'The addressee is a government body: a government, ministry, regulator, supranational body, or each member of a named group of governments.',
  'The act is discrete and can be seen in public (a designation, an adopted rule, a published document, an opened facility, a report sent); standing duties without a discrete act are excluded.',
  'Duties on a parliament to legislate are excluded; a delegation that the government must use within a period is included.',
  'Duties on public bodies as users of AI are answers of the AI Law Provision Matrix, not duties on the state.',
] as const;

/** One coded duty as it arrives from a release file (api/data/state-duties/release-<n>/duties.json) before mapping. */
export interface DutyInput {
  id: string; law_id: string; text_version_id?: string | null; duty_type: DutyType;
  addressee_as_written: string; addressee_kind: AddresseeKind; addressee_group?: string | null; addressee_entity_id?: string | null;
  what: string; articles: string; quote: string; quote_language?: string | null; quote_translation?: string | null; source_url: string;
  deadline_kind: DeadlineKind; deadline_on?: string | null; deadline_on_basis?: string | null; deadline_computed?: boolean;
  deadline_rule_text?: string | null; deadline_anchor?: DeadlineAnchor | null; deadline_offset?: string | null; deadline_anchor_version_id?: string | null;
  deadline_articles?: string | null; deadline_quote?: string | null; recurrence?: string | null; note?: string | null;
  units?: { unit_code: string; unit_name: string; jurisdiction: string; country?: string | null; tracked?: boolean }[];
  /** the matrix answer the anchor date is read from (e.g. 'entry_into_force'): the importer resolves its ledger row */
  deadline_anchor_provision?: string | null;
  // provenance of the coding (the release file); defaults: the release's own values
  coded_on?: string; coder?: string; retrieved_at?: string; text_file_sha256?: string | null; quote_check?: 'pass' | 'fail' | 'not_checked';
  created_by_kind?: 'person' | 'system' | 'ai_model'; recheck?: boolean; recheck_reason?: string | null;
  /** a duty the release file itself rejects (lead decision), with its reason: stored as rejected, never published */
  state?: 'candidate' | 'rejected'; review_note?: string | null;
}

/**
 * Words that judge a government (design §3.11 and §7). They never appear in aipolicy's own words about a duty or a
 * delivery record: not in a status, a label, a coder's sentence or a note. Quotations of a law or of an official source
 * are the source's own words and are not checked (a law may well say "violation"). `violat` is a stem.
 */
export const JUDGING_WORDS = /\b(missed|failed|late|non-compliant|noncompliant|breach(es|ed)?|in breach)\b|violat/i;

const PARTIAL_DATE = /^[0-9]{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12][0-9]|3[01]))?)?$/;
const ISO_PERIOD = /^P(?=.)([0-9]+Y)?([0-9]+M)?([0-9]+W)?([0-9]+D)?$/;
const UNIT_CODE = /^(self|[A-Z0-9][A-Z0-9-]{1,11})$/;
const has = (v: unknown) => typeof v === 'string' && v.trim() !== '';

/**
 * Compares two dates at the precision BOTH have (methodology audit fix pass, rule 1; the database's aip_partial_date_cmp):
 * -1, 0 or 1, or null when either is missing. A month-only date is not read as its first or last day: "2026-02" against
 * "2026-02-02" is 0 (not shown to be before or after).
 */
export function comparePartialDates(a: string | null | undefined, b: string | null | undefined): -1 | 0 | 1 | null {
  if (!a || !b) return null;
  const n = Math.min(a.length, b.length), x = a.slice(0, n), y = b.slice(0, n);
  return x < y ? -1 : x > y ? 1 : 0;
}

/** Whether a deadline has passed on `today` (YYYY-MM-DD): only when the whole period of the date is before today. */
export function deadlinePassed(due: string | null | undefined, today: string): boolean {
  return comparePartialDates(due, today) === -1;
}

/** The problems of one coded duty against this codebook (no database; P7). An empty list is required to import. */
export function dutyProblems(d: DutyInput): string[] {
  const p: string[] = [];
  const at = (m: string) => p.push(m);
  if (!/^SD-[a-z0-9][a-z0-9-]{2,59}-[0-9]{3}$/.test(d.id ?? '')) at('id is SD-<law>-<nnn>');
  else if (d.id !== `SD-${d.law_id}-${d.id.slice(-3)}`) at(`id ${d.id} does not name its law ${d.law_id}`);
  if (!DUTY_TYPES.some((t) => t.key === d.duty_type)) at(`duty_type "${d.duty_type}" is not in the codebook`);
  if (!(ADDRESSEE_KINDS as readonly string[]).includes(d.addressee_kind)) at(`addressee_kind "${d.addressee_kind}" is single_body or each_of_group`);
  for (const k of ['addressee_as_written', 'what', 'articles', 'quote'] as const) if (!has(d[k])) at(`${k} is required`);
  if (d.addressee_kind === 'each_of_group' && !has(d.addressee_group)) at('a duty on each member of a group names the group');
  if ((d.quote ?? '').length > 600) at('quote is longer than 600 characters');
  if ((d.deadline_quote ?? '').length > 600) at('deadline_quote is longer than 600 characters');
  if (d.quote_language && !/^[a-z]{2,3}$/.test(d.quote_language)) at('quote_language is a two- or three-letter code');
  if ((d.quote_language ?? 'en') !== 'en' && !has(d.quote_translation)) at('a quotation not in English carries an aipolicy working translation');
  if (!/^https:\/\//.test(d.source_url ?? '')) at('source_url is an https address');
  if (d.duty_type === 'other' && !has(d.note)) at('a duty of type "other" carries a note');
  // the deadline fits its kind (the database keeps the same rules: sd_duties_*_deadline)
  if (!(DEADLINE_KINDS as readonly string[]).includes(d.deadline_kind)) at(`deadline_kind "${d.deadline_kind}" is not in the codebook`);
  if (d.deadline_on != null && !PARTIAL_DATE.test(d.deadline_on)) at(`deadline_on "${d.deadline_on}" is YYYY, YYYY-MM or YYYY-MM-DD`);
  if (d.recurrence != null && !ISO_PERIOD.test(d.recurrence)) at(`recurrence "${d.recurrence}" is an ISO 8601 period (P2Y)`);
  if (d.deadline_offset != null && !/^-?P(?=.)([0-9]+Y)?([0-9]+M)?([0-9]+W)?([0-9]+D)?$/.test(d.deadline_offset)) at(`deadline_offset "${d.deadline_offset}" is an ISO 8601 period (P12M, or -P9M counted back)`);
  if (d.deadline_anchor != null && !(DEADLINE_ANCHORS as readonly string[]).includes(d.deadline_anchor)) at(`deadline_anchor "${d.deadline_anchor}" is not in the codebook`);
  switch (d.deadline_kind) {
    case 'absolute':
      if (!d.deadline_on) at('an absolute deadline has its date');
      if (!has(d.deadline_quote)) at('an absolute deadline has the words that set it (deadline_quote)');
      if (d.deadline_computed) at('an absolute deadline is written in the text, not computed');
      break;
    case 'relative':
      if (!has(d.deadline_rule_text) || !d.deadline_anchor || !d.deadline_offset) at('a relative deadline has the rule as written, its anchor and its offset');
      if (d.deadline_on && !d.deadline_computed) at('the date of a relative deadline is marked "computed by aipolicy"');
      break;
    case 'recurring':
      if (!d.deadline_on || !d.recurrence) at('a recurring deadline has its first due date and its period');
      break;
    case 'none_stated':
      if (d.deadline_on) at('a duty with no deadline stated has no deadline date');
      break;
  }
  if (d.deadline_on && !d.deadline_on_basis) at('a deadline date says how it was read (deadline_on_basis)');
  // aipolicy's own words never judge a government
  for (const k of ['what', 'note'] as const) if (has(d[k]) && JUDGING_WORDS.test(d[k]!)) at(`${k} uses a word that judges a government (${d[k]!.match(JUDGING_WORDS)![0]})`);
  // who must deliver: one body is the unit "self"; each member of a group is one unit per member
  const units = d.units ?? [];
  const codes = new Set<string>();
  for (const u of units) {
    if (!UNIT_CODE.test(u.unit_code ?? '')) at(`unit "${u.unit_code}" is "self" or a member's code`);
    if (codes.has(u.unit_code)) at(`unit ${u.unit_code} is listed twice`);
    codes.add(u.unit_code);
    if (!has(u.unit_name)) at(`unit ${u.unit_code} has a name`);
  }
  if (units.length) {
    if (d.addressee_kind === 'single_body' && (units.length !== 1 || units[0]!.unit_code !== 'self')) at('a duty on one body has the single unit "self"');
    if (d.addressee_kind === 'each_of_group' && codes.has('self')) at('a duty on each member of a group has one unit per member, not "self"');
  }
  return p;
}
