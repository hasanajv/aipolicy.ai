// Missing-value codes for research files and data releases (docs/DATA-SCIENCE-REVIEW.md, finding 2; collection rule C4).
//
// Today every dataset writes a missing value as free text ("not stated", "none stated", "not stated on this page",
// "not checked in this batch", "unknown", "", null …) and the research importer turns four of those spellings into an empty
// value (api/src/jobs/research-import.ts, NOT_STATED), so the REASON a value is missing is lost on import. Social-science
// archives (ICPSR, GESIS, V-Dem) keep the reason as a code. This module names the codes and classifies the spellings found
// in the December 2026 research files; it changes no data and no importer.
//
// Internal tooling: nothing here is served publicly. The code labels below are DRAFT wording for the owner (they would
// appear in a release README and codebook only after approval).

export type MissingCode = 'not_stated' | 'not_found' | 'not_checked' | 'not_applicable' | 'withheld' | 'not_recorded';

export interface MissingCodeDef { code: MissingCode; label: string; definition: string; example: string }

/** The codes, in the order a researcher would read them. DRAFT labels and definitions. */
export const MISSING_CODES: readonly MissingCodeDef[] = [
  { code: 'not_stated', label: 'Not stated by the source', definition: 'The source was opened and read; it does not give this value.', example: 'A fine decision that names no amount.' },
  { code: 'not_found', label: 'Not found', definition: 'The places listed in the search rules were searched and no source giving this value was found.', example: 'No public statement by the company was found.' },
  { code: 'not_checked', label: 'Not checked in this round', definition: 'Nobody looked for this value yet; it may exist.', example: 'A procurement record not yet matched against the Algorithm Register.' },
  { code: 'not_applicable', label: 'Not applicable', definition: 'The field does not apply to this record.', example: 'Sanction amount of a case that is still pending.' },
  { code: 'withheld', label: 'Withheld', definition: 'Known, but deliberately not published (for example the name of a private individual).', example: 'A complainant who is a private person.' },
  { code: 'not_recorded', label: 'Not recorded', definition: 'Empty in aipolicy\'s data without a recorded reason (older records and imports).', example: 'A legacy record imported before reasons were kept.' },
] as const;

export const MISSING_CODE_SET: ReadonlySet<string> = new Set(MISSING_CODES.map((c) => c.code));

/** The two spellings the importer already empties and that the collection rules keep using inside a field. */
export const IMPORTER_CLEARS = ['not stated', 'not recorded', 'unknown', 'n/a'] as const;

export interface MissingReading {
  /** The code this spelling means, or null when the value is a real value. */
  code: MissingCode | null;
  /** True when the spelling is one the importer turns into an empty value (IMPORTER_CLEARS). */
  clearedByImporter: boolean;
  /** True when the spelling is not one of the standard ones (a lint warning: it may be stored as literal text). */
  nonStandard: boolean;
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * What a raw value means as a missing value. Real values (including "none" and "0", which a source can STATE: "no fine",
 * "no appeal") are never read as missing: only the explicit phrases below are.
 */
export function readMissing(v: unknown): MissingReading {
  if (v === null || v === undefined) return { code: 'not_recorded', clearedByImporter: true, nonStandard: false };
  if (typeof v !== 'string') return { code: null, clearedByImporter: false, nonStandard: false };
  const s = norm(v);
  if (s === '') return { code: 'not_recorded', clearedByImporter: true, nonStandard: true };
  if (MISSING_CODE_SET.has(s)) return { code: s as MissingCode, clearedByImporter: false, nonStandard: false };
  const cleared = (IMPORTER_CLEARS as readonly string[]).includes(s);
  if (s === 'not stated') return { code: 'not_stated', clearedByImporter: true, nonStandard: false };
  if (s === 'not recorded') return { code: 'not_recorded', clearedByImporter: true, nonStandard: false };
  if (s === 'unknown' || s === 'n/a') return { code: s === 'n/a' ? 'not_applicable' : 'not_recorded', clearedByImporter: cleared, nonStandard: true };
  if (/^(none stated|not stated\b.*|not given\b.*|not captured\b.*)$/.test(s)) return { code: 'not_stated', clearedByImporter: false, nonStandard: true };
  if (/^(not found\b.*|no public statement found\b.*|none found\b.*)$/.test(s)) return { code: 'not_found', clearedByImporter: false, nonStandard: true };
  if (/^not checked\b.*$/.test(s)) return { code: 'not_checked', clearedByImporter: false, nonStandard: true };
  if (/^(not applicable|na)$/.test(s)) return { code: 'not_applicable', clearedByImporter: false, nonStandard: true };
  if (/^(withheld|redacted)\b/.test(s)) return { code: 'withheld', clearedByImporter: false, nonStandard: true };
  return { code: null, clearedByImporter: false, nonStandard: false };
}

/** Convenience: the code a value stands for, or null for a real value. */
export const missingCodeOf = (v: unknown): MissingCode | null => readMissing(v).code;
