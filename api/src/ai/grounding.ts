// Mechanical checks that keep AI output tied to its sources. They don't judge style; they reject invention.
//   quoteIn      — an evidence quote must appear word for word (after normalising spacing, case and typography)
//                  in the source it cites.
//   unknownNumbers — every number in a draft (years, amounts, percentages, counts) must appear in the sources.
//   unknownCitations — every citation id must exist in the material the model was given.

export const normalise = (s: string) => s.normalize('NFKC').toLowerCase()
  .replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'").replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"')
  .replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();

/** True when `quote` (at least 12 characters) occurs in `text`. */
export function quoteIn(quote: string | null | undefined, text: string | null | undefined): boolean {
  if (!quote || !text) return false;
  const q = normalise(quote).replace(/^[\u201C"'.\u2026\s]+|[\u201D"'.\u2026\s]+$/g, '');
  return q.length >= 12 && normalise(text).includes(q);
}

/** Numbers that matter: anything with two or more digits, decimals and percentages. Separators are ignored. */
export function numbersOf(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/\d[\d.,'\u2009\u202F]*\d%?|\d%/g)) {
    const n = m[0].replace(/[,'\u2009\u202F ]/g, '').replace(/\.$/, '');
    if (n.replace(/\D/g, '').length >= 2 || n.endsWith('%')) out.add(n);
  }
  return [...out];
}

/** Numbers in `draft` that don't occur anywhere in `sources`. Empty = OK. */
export function unknownNumbers(draft: string, sources: string[]): string[] {
  const known = new Set<string>();
  for (const src of sources) for (const n of numbersOf(src)) { known.add(n); known.add(n.replace(/%$/, '')); }
  return numbersOf(draft).filter((n) => !known.has(n) && !known.has(n.replace(/%$/, '')));
}

export const unknownCitations = (cited: string[], known: Set<string>) => cited.filter((c) => !known.has(c));
