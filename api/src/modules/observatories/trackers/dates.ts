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
