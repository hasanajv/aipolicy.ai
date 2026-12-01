// Personal contact data never appears in a public text (owner decision of 1 Dec 2026, "Open downloads without login":
// "personal data never appears in exports"; lead decision of 1 Dec 2026: e-mail addresses and telephone numbers are removed
// from every public text field, at import AND at export/display time, replaced by "[contact removed]").
//
// Stored source texts are not rewritten by the display-time scrub (no data loss: the official register's words stay in
// the database for a person to see in the admin); every public answer is scrubbed on the way out (app.ts middleware for
// GET /v1/*, and the Algorithm Register's own row mapper), and new imports are scrubbed before they are stored.
// aipolicy's own role addresses (@aipolicy.ai) are not personal data and are kept.

export const CONTACT_REMOVED = '[contact removed]';
/** An e-mail address (Unicode letters allowed in both parts). */
export const EMAIL_RE = /[\p{L}\p{N}_.+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}/gu;
/**
 * A telephone number, conservatively: an international number (+ and 8–15 digits with spaces, dots, dashes or brackets),
 * or a number of at least 9 digits written with separators that follows "tel", "phone", "telephone", "téléphone",
 * "telefon", "tlf" or "ph". A plain figure (an amount, a year, an id) is never matched.
 */
export const PHONE_RE = /(?<![\p{L}\p{N}])\+\d[\d\s().\/-]{6,18}\d(?![\p{N}])|(?<=\b(?:tel|phone|telephone|téléphone|telefon|telefoon|tlf|ph)\.?:?\s{0,3})\(?\d[\d\s().\/-]{7,18}\d(?![\p{N}])/giu;
const OWN = /@aipolicy\.ai$/i;

const digits = (s: string) => s.replace(/\D/g, '').length;

/** The text with every e-mail address and telephone number replaced by "[contact removed]". */
export function scrubContactText(s: string): string {
  if (!s || (s.indexOf('@') < 0 && !/\d{3}/.test(s))) return s;
  return s.replace(EMAIL_RE, (m) => (OWN.test(m) ? m : CONTACT_REMOVED))
    .replace(PHONE_RE, (m) => (digits(m) >= 8 && digits(m) <= 15 ? CONTACT_REMOVED : m));
}

/** Every string inside a value (objects and arrays walked; keys kept). */
export function scrubContactDeep<T>(v: T): T {
  if (typeof v === 'string') return scrubContactText(v) as unknown as T;
  if (Array.isArray(v)) return v.map(scrubContactDeep) as unknown as T;
  if (v && typeof v === 'object' && !(v instanceof Date) && !Buffer.isBuffer(v)) {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) out[k] = scrubContactDeep(x);
    return out as T;
  }
  return v;
}

/** True when a text still holds an e-mail address (other than aipolicy's own). For tests and the data-release check. */
export function hasEmail(s: string): string[] {
  return [...new Set((s.match(EMAIL_RE) ?? []).filter((m) => !OWN.test(m)))];
}
