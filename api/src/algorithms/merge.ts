// The merge rules of the Global Algorithm Register, the same as those of the Excel deliverable
// (research build/build_workbook.py): a source belongs to the first collector that lists it, rows are validated,
// personal e-mail addresses are removed from contact fields, rows repeated inside a source are dropped, and rows that
// look like the same system in two sources are flagged (never removed). Nothing is invented here.
import { scrubContactText } from '../core/contact-scrub.js';
import crypto from 'node:crypto';
import { SPEC_FIELDS, kindOf, type SpecField } from './constants.js';
import { inVocab, isFalsy, missingFields } from '../modules/quality/validate.js';

export type Entry = { [K in SpecField]: string | null } & { source_id: string; source_record_id: string };
export interface RegisterRow extends Entry { id: string; kind: string; workbook_id?: string | null; possible_duplicate_of?: string | null }

/** The Register's controlled vocabularies (exported for the data quality report, M1.14). */
export const ENUMS: Record<string, Set<string>> = {
  level: new Set(['national', 'regional', 'local', 'supranational', 'other_public']),
  status: new Set(['in_use', 'in_development', 'pilot', 'decommissioned', 'planned', 'not_stated']),
  developer_type: new Set(['in_house', 'external', 'mixed', 'not_stated']),
  impact_assessment: new Set(['yes', 'no', 'not_stated']),
  personal_data: new Set(['yes', 'no', 'not_stated']),
  automation_level: new Set(['fully_automated_decision', 'human_decides_with_support', 'no_decision_about_individuals', 'not_stated']),
};
const SCRUB_KEEP = new Set(['source_id', 'source_record_id', 'entry_url', 'id']);
const REQUIRED = ['source_id', 'entry_url', 'retrieved_at', 'jurisdiction', 'public_body', 'name_original'] as const;
const EMAIL = /[\p{L}\p{N}_.+-]+@[\p{L}\p{N}_-]+\.[\p{L}\p{N}_.-]+/gu;

/** Lower-case, accents removed, everything that is not a letter or digit of the basic alphabet becomes one space. */
export function norm(s: string | null | undefined): string {
  return (s ?? '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

/**
 * The public id of a row. It depends only on the source and the entry's id in that source, so it is the same in every
 * monthly snapshot, whatever the order of the rows.
 */
export function stableId(sourceId: string, sourceRecordId: string): string {
  return 'AR-' + crypto.createHash('sha256').update(`${sourceId}\u001f${sourceRecordId}`).digest('hex').slice(0, 10).toUpperCase();
}
/** The key of a row inside its source: the source's own id, or the normalised body and name when it has none. */
const recordKey = (e: { source_record_id?: string | null; public_body: string | null; name_original: string | null }) =>
  String(e.source_record_id || `${norm(e.public_body)}|${norm(e.name_original)}`);

/** Organisational mailboxes are kept; an address that looks like first.last@ is treated as personal and removed. */
export function scrubContact(c: string): string {
  return c.replace(EMAIL, (m) => {
    const local = m.split('@')[0]!;
    return /^[a-z]+[._][a-z]+/i.test(local) && !/^(info|contact|privacy|data|service|support|press|foi|enquir|algor|ai)/i.test(local) ? '[personal address removed]' : m;
  });
}

/**
 * A text that a spreadsheet would read as a formula gets a leading apostrophe (numbers such as -12.5 are left alone).
 * Leading white space counts: a tab, a carriage return or a space before the = + - @ does not stop a spreadsheet.
 */
export function guardFormula(v: string): string {
  return v && /^\s*[=+\-@]/.test(v) && !/^\s*[+-]?[\d.,]+\s*$/.test(v) ? `'${v}` : v;
}

export interface Problem { source_id: string | null; source_record_id: string | null; problem: string }
/**
 * Validate one row as the workbook build does. Returns null (and a problem) when a required field is missing; otherwise
 * the row with invalid enum values set to not_stated, the derived codes defaulted and the contact scrubbed.
 */
export function validateEntry(raw: Record<string, unknown>, problems: Problem[] = []): Entry | null {
  const e: Record<string, any> = {};
  for (const f of SPEC_FIELDS) e[f] = raw[f] === undefined || raw[f] === '' ? null : raw[f];
  const sid = (e.source_id as string | null) ?? null, rid = (e.source_record_id as string | null) ?? null;
  const miss = missingFields(e, REQUIRED, isFalsy);   // shared validation library (M1.14); a falsy value is missing, as before
  if (miss.length) { problems.push({ source_id: sid, source_record_id: rid, problem: `missing ${miss.join(',')}` }); return null; }
  for (const [k, allowed] of Object.entries(ENUMS)) {
    if (!inVocab(e[k], allowed)) {
      problems.push({ source_id: sid, source_record_id: rid, problem: `${k}=${JSON.stringify(e[k])} not valid; set to not_stated` });
      if (allowed.has('not_stated')) e[k] = 'not_stated';
    }
  }
  for (const k of ['policy_area', 'function', 'technology']) {
    if (!e[k]) e[k] = k !== 'technology' ? 'not_coded' : 'not_stated';
    if (!e[`${k}_basis`]) e[`${k}_basis`] = 'not_coded';
  }
  if (!e.automation_basis) e.automation_basis = 'not_coded';
  // Lead decision of 1 Dec 2026: no e-mail address (personal or organisational) or telephone number in any public text
  // field (core/contact-scrub.ts, "[contact removed]"); the identifiers and the entry's address are left as they are.
  for (const f of SPEC_FIELDS) if (typeof e[f] === 'string' && !SCRUB_KEEP.has(f)) e[f] = scrubContactText(e[f] as string);
  for (const f of SPEC_FIELDS) if (typeof e[f] === 'string') e[f] = (e[f] as string).replace(/\u0000/g, ' ');
  e.source_record_id = recordKey(e as Entry);
  return e as Entry;
}

/** Drop rows repeated inside a source (same source and same id in the source): the first is kept. */
export function dedupeWithinSource<T extends Entry>(rows: T[]): { kept: T[]; dropped: number } {
  const seen = new Set<string>(), kept: T[] = [];
  let dropped = 0;
  for (const e of rows) {
    const key = `${e.source_id}\u001f${e.source_record_id}`;
    if (seen.has(key)) { dropped++; continue; }
    seen.add(key); kept.push(e);
  }
  return { kept, dropped };
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** The order of the Register sheet: country, source, body, name. */
export function registerOrder<T extends Entry>(rows: T[]): T[] {
  const keyed = rows.map((e, i) => ({ e, i, k: [e.jurisdiction ?? '', e.source_id, norm(e.public_body), norm(e.name_original)] as const }));
  keyed.sort((a, b) => cmp(a.k[0], b.k[0]) || cmp(a.k[1], b.k[1]) || cmp(a.k[2], b.k[2]) || cmp(a.k[3], b.k[3]) || a.i - b.i);
  return keyed.map((x) => x.e);
}

/**
 * "Possibly the same system": same country, same normalised body and name, different source. Rows must be in register
 * order. The official entry is the one the flag points at when the other row is not an official register entry.
 * Returns id → id of the row it may duplicate. Flagged, never merged.
 */
export function possibleDuplicates(rows: Pick<RegisterRow, 'id' | 'kind' | 'source_id' | 'jurisdiction' | 'public_body' | 'name_original'>[]): Map<string, string> {
  const idx = new Map<string, (typeof rows)[number]>(), out = new Map<string, string>();
  for (const e of rows) {
    const b = norm(e.public_body), n = norm(e.name_original);
    if (!b || !n) continue;
    const k = `${e.jurisdiction}\u001f${b}\u001f${n}`;
    const first = idx.get(k);
    if (!first) { idx.set(k, e); continue; }
    if (first.kind !== 'official_register' && e.kind === 'official_register') { idx.set(k, e); out.set(first.id, e.id); continue; }
    if (first.source_id !== e.source_id) out.set(e.id, first.id);
  }
  return out;
}

/** Validated rows → register rows with stable ids and kinds, in register order, with the duplicate flag. */
export function toRegisterRows(entries: Entry[]): RegisterRow[] {
  const rows: RegisterRow[] = registerOrder(entries).map((e) => ({ ...e, id: stableId(e.source_id, e.source_record_id), kind: kindOf(e.source_id), possible_duplicate_of: null }));
  for (const [id, of] of possibleDuplicates(rows)) rows.find((r) => r.id === id)!.possible_duplicate_of = of;
  return rows;
}

/** The first year in a start date as the source wrote it (1900 to 2100), or null. */
export function yearOf(v: string | null | undefined): number | null {
  const m = /^(\d{4})/.exec(String(v ?? ''));
  if (!m) return null;
  const y = Number(m[1]);
  return y >= 1900 && y <= 2100 ? y : null;
}

/** A hash of the fields that are compared from month to month. */
export function contentHash(e: Record<string, unknown>, fields: readonly string[]): string {
  return crypto.createHash('sha256').update(JSON.stringify(fields.map((f) => e[f] ?? null))).digest('hex').slice(0, 32);
}
