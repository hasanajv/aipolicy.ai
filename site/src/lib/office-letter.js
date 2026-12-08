// The letter to ask a public office for information (Monday prompt of 7 Dec 2026, Phase 9 A.3; docs/OFFICE-LOOKUP.md §4).
// Assembled ONLY in the reader's browser: this module makes no network request and stores nothing; the name and address
// a person types stay in the page and are gone when it closes (api/test/office-lookup.test.ts proves the module and the
// component that uses it contain no request, beacon, storage or form submission).
//
// A template sentence carries its legal basis; the letter asks only for what the cited article gives a right to and
// never claims that a system was used on the person. Placeholders: {office} {office_address} {name} {address} {date}
// {reference} {systems}. A placeholder left empty by the reader becomes a visible blank line "________".

const BLANK = '________';
export const PLACEHOLDERS = ['office', 'office_address', 'name', 'address', 'date', 'reference', 'systems'];

/** Fills one sentence; unknown placeholders are left out, empty ones become a blank to fill by hand. */
export function fillSentence(text, values) {
  return String(text).replace(/\{(\w+)\}/g, (_, k) => (PLACEHOLDERS.includes(k) ? (String(values?.[k] ?? '').trim() || BLANK) : ''));
}

/** The letter of one template in one language: { lang, official, text, sentences: [{ text, basis }] }, or null. */
export function assembleLetter(template, lang, values) {
  const version = (template?.languages ?? []).find((l) => l.lang === lang);
  if (!version) return null;
  const sentences = version.sentences.map((s) => ({ text: fillSentence(s.text, values), basis: s.basis ?? null }));
  return { lang, official: !!version.official, text: sentences.map((s) => s.text).join('\n\n'), sentences };
}

/** Languages a template offers, official ones first (the reading aid in English is labelled as such by the page). */
export function letterLanguages(template) {
  return [...(template?.languages ?? [])].sort((a, b) => Number(b.official) - Number(a.official)).map((l) => ({ lang: l.lang, official: !!l.official }));
}
