// Research-file lint (docs/DATA-SCIENCE-REVIEW.md, part C: collection rules C1–C8).
//
// Reads the JSON lines a research round writes (api/data/research-<yyyy-mm>/<dataset>/batch-N.jsonl) and reports where a
// line departs from the collection rules: stable line id, jurisdiction codes, ISO dates without notes inside the value,
// standard missing-value spellings, and sources with address, retrieval day, quotation and archived copy. It never changes
// a file and never decides publication (that stays with the independent check and the importer). Internal tooling.
import { isJurisdiction } from '../quality/validate.js';
import { readMissing, MISSING_CODE_SET } from './missing.js';
import { resolveJurisdiction } from './jurisdictions.js';

export type LintRule = 'C1_id' | 'C2_country' | 'C2_subdivision' | 'C3_date' | 'C4_missing' | 'C5_source' | 'C6_archive' | 'C7_language' | 'C8_check';
export interface LintIssue { line: number; id: string | null; rule: LintRule; severity: 'error' | 'warning' | 'info'; field: string | null; detail: string }

/** The recommended line id: <dataset prefix>-<yyyy>-<mm>-b<batch>-<number>, lower case (e.g. enf-2026-12-b1-001). */
export const LINE_ID = /^[a-z][a-z0-9]*(-[a-z0-9]+)*-\d{4}-\d{2}-b\d+-[a-z0-9-]*\d+$/;
const PARTIAL_DATE = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;
/** Field names that hold a date (keys of the research files and the importer's isDateField). */
const DATE_KEY = /(^date$|^date_key$|^date_start$|_on$|_date$|^date_|_as_of$|^retrieved$)/;
/** Keys whose values are prose about a value (basis, notes, quotations), never the value itself. */
const PROSE_KEY = /(basis|note|notes|quote|quotes|quote_original|_reason|summary|why|description)$/;
const SKIP_SUBTREES = new Set(['quotes', 'check']);

const idOf = (x: Record<string, unknown>) => (typeof x.id === 'string' && x.id ? x.id : typeof x.key === 'string' && x.key ? x.key : null);

function* walk(o: unknown, key = '', path = ''): Generator<[string, string, unknown]> {
  if (Array.isArray(o)) { for (const v of o) yield* walk(v, key, `${path}[]`); return; }
  if (o && typeof o === 'object') {
    for (const [k, v] of Object.entries(o)) { if (SKIP_SUBTREES.has(k) || PROSE_KEY.test(k)) continue; yield* walk(v, k, path ? `${path}.${k}` : k); }
    return;
  }
  yield [key, path, o];
}

/** A backfill line fills one field of one existing record (Track B1): {id, record_id, field, value | missing_reason, ...}. */
export const isBackfillLine = (x: Record<string, unknown>) => typeof x.record_id === 'string' && typeof x.field === 'string' && !('sources' in x);
const BACKFILL_RESULTS = new Set(['pending', 'pass', 'fail', 'verified_via_proxy']);
const BACKFILL_DATE_FIELD = /(_date$|_on$|^first_published$|^source_updated$|^date)/;

/** Lint one backfill line: id, record, field, a value with its quotation and source or a standard missing code (C4),
 *  ISO dates (C3), archived copy or a note why there is none (C6), and the check verdict (C8). */
export function lintBackfillLine(x: Record<string, unknown>, line: number, seenIds: Set<string>): LintIssue[] {
  const out: LintIssue[] = [];
  const id = idOf(x);
  const add = (rule: LintRule, severity: LintIssue['severity'], field: string | null, detail: string) => out.push({ line, id, rule, severity, field, detail });
  if (typeof x.id !== 'string' || !x.id) add('C1_id', 'error', 'id', 'no "id": the filled value cannot be traced back to this line');
  else {
    if (!LINE_ID.test(x.id)) add('C1_id', 'warning', 'id', `id "${x.id.slice(0, 40)}" does not follow <prefix>-<yyyy>-<mm>-b<batch>-<nnn>`);
    if (seenIds.has(x.id)) add('C1_id', 'error', 'id', `id "${x.id.slice(0, 40)}" repeats an earlier line`);
    seenIds.add(x.id);
  }
  // Rules in Practice lines name their table; Governance observations and delivery records have numeric ids
  const numericTable = x.table === 'gov_observations' || x.table === 'sd_delivery';
  if (!(numericTable ? /^\d{1,12}$/ : /^[A-Z]{2}-[0-9A-F]{6,16}$/).test(String(x.record_id))) add('C1_id', 'error', 'record_id', `"${String(x.record_id).slice(0, 30)}" is not a record id`);
  // a placeholder spelling of a missing value next to a standard code in "missing_reason" (value "not stated",
  // missing_reason "not_stated" or "withheld") is a missing-value line, not a filled value; the code in missing_reason is
  // the reason kept, and a spelling that names another code is a warning
  const spelled = readMissing(x.value).code;
  const placeholder = typeof x.missing_reason === 'string' && MISSING_CODE_SET.has(x.missing_reason) && typeof x.value === 'string' && spelled != null;
  if (placeholder && spelled !== x.missing_reason) add('C4_missing', 'warning', 'missing_reason', `the value "${String(x.value).slice(0, 30)}" reads as ${spelled}; the reason kept is missing_reason "${String(x.missing_reason)}"`);
  const filled = x.value != null && x.value !== '' && !placeholder;
  const field = String(x.field);
  if (filled) {
    if (x.missing_reason != null) add('C4_missing', 'error', 'missing_reason', 'a value and a missing-value reason on the same line');
    if (typeof x.quote !== 'string' || x.quote.trim().length < 3) add('C5_source', 'error', 'quote', 'a filled value without a verbatim quotation');
    if (typeof x.source_url !== 'string' || !/^https?:\/\//.test(x.source_url)) add('C5_source', 'error', 'source_url', 'a filled value without an http(s) source address');
    if (typeof x.retrieved !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(x.retrieved)) add('C5_source', 'warning', 'retrieved', 'no retrieval day ("retrieved": YYYY-MM-DD)');
    if (typeof x.archive_url !== 'string' || !/^https?:\/\//.test(x.archive_url)) {
      if (typeof x.archive_note !== 'string' || !x.archive_note.trim()) add('C6_archive', 'warning', 'archive_url', 'no archived copy and no "archive_note" saying why');
    }
    if (BACKFILL_DATE_FIELD.test(field) && typeof x.value === 'string' && !PARTIAL_DATE.test(x.value)) add('C3_date', 'error', field, `"${x.value.slice(0, 40)}" is not a date in YYYY, YYYY-MM or YYYY-MM-DD`);
    if (x.check_result === 'verified_via_proxy' && (typeof x.official_url !== 'string' || !/^https?:\/\//.test(x.official_url))) add('C5_source', 'error', 'official_url', 'verified_via_proxy without the official address readers can open');
  } else {
    if (typeof x.missing_reason !== 'string' || !MISSING_CODE_SET.has(x.missing_reason)) add('C4_missing', 'error', 'missing_reason', `no value and "${String(x.missing_reason)}" is not a standard missing-value code`);
    // pass on a missing-value line is an error, unless the checker says it checked the missing-value code: then it is
    // read as the check of that code (a warning), and nothing is imported either way
    if (x.check_result === 'pass') {
      if (typeof x.check_note === 'string' && /missing-value|C4 code/i.test(x.check_note)) add('C8_check', 'warning', 'check_result', 'pass on a line without a value: read as the check of its missing-value code (nothing is imported)');
      else add('C8_check', 'error', 'check_result', 'a check verdict of pass on a line without a value');
    }
    // the proxy source was read and does not give the value: a statement about the reading, never imported as a value
    else if (x.check_result === 'verified_via_proxy') add('C8_check', 'warning', 'check_result', 'verified_via_proxy on a line without a value (the proxy source does not give it; nothing is imported)');
  }
  if (typeof x.check_result !== 'string' || !BACKFILL_RESULTS.has(x.check_result)) add('C8_check', 'error', 'check_result', `"${String(x.check_result)}" is not pending, pass, fail or verified_via_proxy`);
  else if (x.check_result === 'pending' && filled) add('C8_check', 'info', 'check_result', 'filled value not yet checked independently');
  return out;
}

export function lintLine(x: Record<string, unknown>, line: number, seenIds: Set<string>): LintIssue[] {
  if (isBackfillLine(x)) return lintBackfillLine(x, line, seenIds);
  const out: LintIssue[] = [];
  const id = idOf(x);
  const add = (rule: LintRule, severity: LintIssue['severity'], field: string | null, detail: string) => out.push({ line, id, rule, severity, field, detail });

  // C1 a stable id on every line
  if (typeof x.id !== 'string' || !x.id) add('C1_id', 'error', 'id', x.key ? 'no "id" (a "key" is present): the imported record cannot be traced back to this line by id' : 'no "id": the imported record cannot be traced back to this line');
  else {
    if (!LINE_ID.test(x.id)) add('C1_id', 'warning', 'id', `id "${x.id.slice(0, 40)}" does not follow <prefix>-<yyyy>-<mm>-b<batch>-<nnn>`);
    if (seenIds.has(x.id)) add('C1_id', 'error', 'id', `id "${x.id.slice(0, 40)}" repeats an earlier line`);
    seenIds.add(x.id);
  }

  // C2 jurisdiction: ISO 3166-1 alpha-2, EU or INT in "country"; sub-national as ISO 3166-2 in "subdivision"
  const country = x.country;
  if (country == null || country === '') add('C2_country', 'warning', 'country', 'no "country" code');
  else if (!isJurisdiction(country)) add('C2_country', 'error', 'country', `"${String(country).slice(0, 30)}" is not an ISO 3166-1 alpha-2, EU or INT code`);
  const jText = x.jurisdiction ?? x.subnational_unit;
  if (typeof x.subdivision === 'string' && !isJurisdiction(x.subdivision, { subnational: true })) add('C2_subdivision', 'error', 'subdivision', `"${x.subdivision}" is not an ISO 3166-2 code`);
  else if (x.subdivision == null && typeof jText === 'string' && isJurisdiction(country)) {
    const r = resolveJurisdiction(country, jText);
    if (r.subdivision) add('C2_subdivision', 'info', 'subdivision', `"${jText.slice(0, 40)}" can be coded as subdivision ${r.subdivision}${r.level === 'local' ? ' (local level)' : ''}`);
    else if (r.unresolved) add('C2_subdivision', 'warning', 'jurisdiction', `"${jText.slice(0, 40)}" is free text that could not be read as a level or an ISO 3166-2 code`);
  }

  // C3 dates and C4 missing values (outside quotations, notes and the check object)
  for (const [key, path, v] of walk(x)) {
    const m = readMissing(v);
    if (typeof v === 'string' && m.code && m.nonStandard) add('C4_missing', 'warning', path, `"${v.slice(0, 40)}" is a non-standard missing value: write "not stated" (or "not recorded") and give the reason in "missing"${m.clearedByImporter ? '' : '; an importer that matches the exact phrase only (scaffold fields) may store this text as a value'}`);
    if (!DATE_KEY.test(key) || typeof v !== 'string') continue;
    if (m.code) continue;
    if (/^\d{4}-\d{2}-\d{2}T/.test(v)) continue;   // a timestamp: the importer cuts it to its day
    if (!PARTIAL_DATE.test(v)) add('C3_date', 'error', path, `"${v.slice(0, 50)}" is not a date in YYYY, YYYY-MM or YYYY-MM-DD${/^\d{4}-\d{2}-\d{2}\s*\(/.test(v) ? ': move the note into "<field>_basis"' : ''}`);
  }

  // C5 sources and C6 archived copies; C7 language of the source
  const sources = Array.isArray(x.sources) ? (x.sources as Record<string, unknown>[]) : [];
  if (!sources.length && !x.source_url) add('C5_source', 'error', 'sources', 'no source');
  sources.forEach((s, i) => {
    const f = `sources[${i}]`;
    if (typeof s.url !== 'string' || !/^https?:\/\//.test(s.url)) add('C5_source', 'error', f, 'source without an http(s) address');
    const ret = s.retrieved ?? s.retrieved_at;
    if (typeof ret !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(ret)) add('C5_source', 'warning', f, 'no retrieval day ("retrieved": YYYY-MM-DD)');
    if (typeof s.quote !== 'string' || !s.quote.trim()) add('C5_source', 'info', f, 'no quotation from this source');
    if (typeof s.archive_url !== 'string' || !/^https?:\/\//.test(s.archive_url)) add('C6_archive', 'warning', f, 'no archived copy ("archive_url", e.g. a Wayback Machine capture)');
    if (typeof s.language !== 'string' || !s.language.trim()) add('C7_language', 'info', f, 'no language code of the source ("language", ISO 639-1)');
  });

  // C8 the independent check's verdict
  const check = x.check as Record<string, unknown> | undefined;
  if (!check || typeof check.status !== 'string') add('C8_check', 'info', 'check', 'no independent check verdict on this line (yet)');
  return out;
}

export interface BatchSummary {
  file: string; lines: number; withId: number; errors: number; warnings: number;
  byRule: Record<string, number>; sources: number; sourcesArchived: number; sourcesRetrieved: number;
  countries: string[]; dateRange: [string, string] | null; checkStatuses: Record<string, number>;
}

/** Lint every line of one batch; the summary is the batch's coverage manifest (what it holds, how well it follows the rules). */
export function lintBatch(file: string, lines: Record<string, unknown>[]): { issues: LintIssue[]; summary: BatchSummary } {
  const seen = new Set<string>();
  const issues = lines.flatMap((x, i) => lintLine(x, i + 1, seen));
  const byRule: Record<string, number> = {};
  for (const i of issues) if (i.severity !== 'info') byRule[i.rule] = (byRule[i.rule] ?? 0) + 1;
  const countries = new Set<string>();
  const dates: string[] = [];
  const checkStatuses: Record<string, number> = {};
  let sources = 0, archived = 0, retrieved = 0;
  for (const x of lines) {
    if (typeof x.country === 'string' && x.country) countries.add(x.country);
    const d = x.date_key ?? x.main_date ?? x.date ?? x.event_date;
    if (typeof d === 'string' && PARTIAL_DATE.test(d)) dates.push(d);
    const st = isBackfillLine(x) ? x.check_result : (x.check as any)?.status; checkStatuses[typeof st === 'string' ? st : 'none'] = (checkStatuses[typeof st === 'string' ? st : 'none'] ?? 0) + 1;
    for (const s of (Array.isArray(x.sources) ? x.sources : []) as Record<string, unknown>[]) {
      sources++;
      if (typeof s.archive_url === 'string' && s.archive_url) archived++;
      if (typeof (s.retrieved ?? s.retrieved_at) === 'string') retrieved++;
    }
  }
  dates.sort();
  return {
    issues,
    summary: {
      file, lines: lines.length, withId: lines.filter((x) => typeof x.id === 'string' && x.id).length,
      errors: issues.filter((i) => i.severity === 'error').length, warnings: issues.filter((i) => i.severity === 'warning').length,
      byRule, sources, sourcesArchived: archived, sourcesRetrieved: retrieved, countries: [...countries].sort(),
      dateRange: dates.length ? [dates[0]!, dates[dates.length - 1]!] : null, checkStatuses,
    },
  };
}
