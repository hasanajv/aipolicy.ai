// The data licence line of the three databases (owner decision of 18 November 2026; docs/architecture/DECISIONS.md).
// The wording lives in the content files; this only links the licence name to the licence text.
import { brandify } from './Brand.jsx';
const NAME = 'CC BY 4.0';
export const LICENCE_URL = 'https://creativecommons.org/licenses/by/4.0/';

export default function LicenceText({ text }) {
  const i = String(text ?? '').indexOf(NAME);
  if (i < 0) return text == null ? null : brandify(text);
  return <>{brandify(text.slice(0, i))}<a href={LICENCE_URL} rel="license noopener" target="_blank">{NAME}</a>{brandify(text.slice(i + NAME.length))}</>;
}

/** Fills {year} and {accessed} of a citation: the year of the data (else this year) and today's date, as `longDate` writes it. */
export function citationParts(dataDate, longDate) {
  const y = String(dataDate ?? '').match(/^(\d{4})/);
  return { year: y ? y[1] : String(new Date().getUTCFullYear()), accessed: longDate(new Date().toISOString().slice(0, 10)) };
}
