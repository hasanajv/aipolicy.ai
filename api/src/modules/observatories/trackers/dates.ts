// Date precision of the observatories' trackers (lead decisions of 1 Dec 2026, after the independent fact-check): a date is
// stored and shown at the precision its source gives — YYYY, YYYY-MM or YYYY-MM-DD — with how it is known (a date_basis
// field of the record type); a day is never manufactured. The site's formatter (site obs/data.js dateText) prints each form as
// it is ("2023", "April 2023", "21 August 2023"). Every collector and tracker uses these rules.

/** A date at the precision its source states ("year", "month", "day"; ATLAS's start-date-granularity). */
export function atPrecision(date: string | null | undefined, granularity: string | null | undefined): string | null {
  if (!date) return null;
  const g = String(granularity ?? '').toLowerCase();
  return g === 'year' ? date.slice(0, 4) : g === 'month' ? date.slice(0, 7) : date.slice(0, 10);
}

/** A feed date: a nominal date (the 1st of a month at midnight, as OpenAI's case pages carry it while naming the month of the
 *  report they were first published in) is kept as YYYY-MM; any other date is the day of the post. */
export function feedDate(published: string): { date: string; basis: string } {
  const iso = new Date(published).toISOString();
  return /-01T00:00:00/.test(iso) ? { date: iso.slice(0, 7), basis: 'month of the report the page names (the feed gives a nominal 1st of the month)' }
    : { date: iso.slice(0, 10), basis: 'date of the post' };
}

/** Research Publications store OpenAlex's publication_date and keep no precision field; OpenAlex sets 1 January when only the
 *  year is known. Where the data cannot say more, a 1 January date of a record indexed by OpenAlex (not dated by arXiv) is
 *  read as the year only. */
export const rpDateSql = (t = 't', col = `${t}.published_on`) =>
  `CASE WHEN ${col} ~ '^\\d{4}-01-01$' AND ${t}.openalex_id IS NOT NULL AND ${t}.arxiv_id IS NULL THEN left(${col}, 4) ELSE ${col} END`;

// ------------------------------------------------------------------ comparing dates of different precision (methodology audit, 1 Dec 2026, C5)
// THE RULE (one for every tracker figure and chart): a date is compared at ITS OWN precision. Against a boundary day,
//   a date known to the day   counts when it is that day or later;
//   a date known to the month counts when its month is the boundary's month or later;
//   a date known to the year  counts when its year is the boundary's year or later.
// "Before" a boundary is the exact opposite, so two windows that meet at a boundary never both count an item and never
// both leave it out. A text comparison against a full day ('2025-12' >= '2025-12-01' is false) would push every month- or
// year-precision date at the boundary to the earlier side; these helpers cut the boundary to the date's own length first.
/** A usable date text: YYYY, YYYY-MM or YYYY-MM-DD. */
export const DATE_RE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const DATE_SQL_RE = `'^\\d{4}(-\\d{2}(-\\d{2})?)?$'`;
/** JS mirror of the SQL rule (tests and callers that hold the values). */
export const onOrAfter = (date: string | null | undefined, boundary: string): boolean => !!date && DATE_RE.test(date) && date >= boundary.slice(0, date.length);
export const onOrBefore = (date: string | null | undefined, boundary: string): boolean => !!date && DATE_RE.test(date) && date <= boundary.slice(0, date.length);
/** The precision of a date text. */
export const precisionOfDate = (date: string | null | undefined): 'day' | 'month' | 'year' | 'none' =>
  !date || !DATE_RE.test(date) ? 'none' : date.length === 10 ? 'day' : date.length === 7 ? 'month' : 'year';
/** SQL: the boundary day `n` months before today, and today (YYYY-MM-DD text). */
export const monthsAgoSql = (n: number) => `to_char(now() - interval '${Math.trunc(n)} months', 'YYYY-MM-DD')`;
export const TODAY_SQL = `to_char(now(), 'YYYY-MM-DD')`;
/** SQL: `date` (a YYYY[-MM[-DD]] text expression) is on or after / on or before the boundary day, at the date's own
 *  precision. False for a missing or unusable date (never NULL, so NOT(...) is safe). */
export const onOrAfterSql = (date: string, boundary: string) => `coalesce((${date}) ~ ${DATE_SQL_RE} AND (${date}) >= left(${boundary}, length(${date})), false)`;
export const onOrBeforeSql = (date: string, boundary: string) => `coalesce((${date}) ~ ${DATE_SQL_RE} AND (${date}) <= left(${boundary}, length(${date})), false)`;
/** SQL: dated in the last `n` months up to today (both ends by the rule above). */
export const inLastMonthsSql = (date: string, n: number) => `(${onOrAfterSql(date, monthsAgoSql(n))} AND ${onOrBeforeSql(date, TODAY_SQL)})`;
/** SQL: dated in the `n` months before the last `n` months (from 2n months ago up to, not including, n months ago). */
export const inMonthsBeforeSql = (date: string, n: number) => `(${onOrAfterSql(date, monthsAgoSql(2 * n))} AND NOT ${onOrAfterSql(date, monthsAgoSql(n))})`;
/** SQL: from today on. */
export const fromTodaySql = (date: string) => onOrAfterSql(date, TODAY_SQL);
/** The sentence served with every figure that uses a window (DRAFT wording). */
export const PRECISION_RULE_TEXT = 'A date known only to the month or the year is compared at that precision: it counts when its month (or year) is the month (or year) of the window\'s first day or later.';

// ------------------------------------------------------------------ the rounding rule for shares (methodology audit, C6)
// ONE rule for the platform (site: components/dbviz/lib.js pctText follows the same words): a share is shown as the two
// counts ("n of N") and a whole per cent, rounded half up; "<1" when the share is above zero but rounds to 0, ">99" when
// it is below the whole but rounds to 100; no percentage when the denominator is zero.
export const SHARE_ROUNDING_RULE = 'Shares are shown as the two counts and a whole per cent, rounded half up; "<1 %" when above zero but below 0.5 %, ">99 %" when below the whole but at least 99.5 %; no percentage when the denominator is zero.';
export function sharePercent(n: number, of: number): { percent: number | null; percent_text: string | null } {
  if (!(of > 0) || !(n >= 0)) return { percent: null, percent_text: null };
  const p = Math.floor((n / of) * 100 + 0.5);
  if (n > 0 && p === 0) return { percent: 0, percent_text: '<1' };
  if (n < of && p >= 100) return { percent: 100, percent_text: '>99' };
  return { percent: p, percent_text: String(p) };
}
