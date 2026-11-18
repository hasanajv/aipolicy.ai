// The shared validation library (M1.14; docs/DATA-QUALITY.md). One place for the checks every dataset makes: required
// fields, dates at the precision a source gives them (year, year-month or day), ISO 3166 country and jurisdiction codes,
// controlled vocabularies, web addresses (http(s) only, never with a user name or password in them), source and licence
// presence, and publication readiness.
//
// The existing dataset validators use these functions where they had their own copy of the same rule, with options that
// keep each one's behaviour exactly as it was (proved by their unchanged tests): the Incident Map's `validateCase`
// (text cleaning, dates, addresses), the Register's `validateEntry` (required fields, vocabularies) and the Law &
// Standards snapshot import and verification engine (the date shape). Nothing here reads a dataset module (boundary
// rule R4); the dataset-specific field lists and vocabularies are passed in by the caller.
import { createRequire } from 'node:module';
import { httpUrl as publicHttpUrl } from '../../core/url.js';

const require = createRequire(import.meta.url);
const iso: { isValid(c: string): boolean } = require('i18n-iso-countries');

// ------------------------------------------------------------------ text
/** Control characters (except tab and line breaks) become spaces; trimmed; empty → null. Numbers are kept as text. */
export function cleanText(v: unknown): string | null {
  if (v == null) return null;
  const s = (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').trim();
  return s || null;
}
/** Empty for completeness checks: null, undefined, a blank string, an empty list. */
export const isBlank = (v: unknown) => v == null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && v.length === 0);
/** Falsy (the Register importer's rule: an empty string or null; a space is a value). */
export const isFalsy = (v: unknown) => !v;

/** The required fields a row is missing (in the order given). `blank` decides what counts as missing. */
export function missingFields<T extends string>(row: Record<string, unknown>, fields: readonly T[], blank: (v: unknown) => boolean = isBlank): T[] {
  return fields.filter((f) => blank(row[f]));
}

// ------------------------------------------------------------------ dates
/** The shape of a date as sources give it: YYYY, YYYY-MM or YYYY-MM-DD (digits only; month and day not range-checked).
 *  Used by the Law & Standards snapshot import, the extraction step and the verification engine. */
export const DATE_SHAPE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
/** A partial ISO date with month 01–12 and day 01–31 (the Incident Map specification). */
export const ISO_PARTIAL_DATE = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;
export type DatePrecision = 'year' | 'month' | 'day';
/** A date at the precision the source gives it; a full timestamp is cut to its day; anything else → null. */
export function partialDate(v: unknown): string | null {
  const s = cleanText(v);
  if (!s) return null;
  const d = /^\d{4}-\d{2}-\d{2}[T ]/.test(s) ? s.slice(0, 10) : s;
  return ISO_PARTIAL_DATE.test(d) ? d : null;
}
export const precisionOf = (d: string | null | undefined): DatePrecision | null =>
  !d || !ISO_PARTIAL_DATE.test(d) ? null : d.length === 4 ? 'year' : d.length === 7 ? 'month' : 'day';
/** A partial date that exists in the calendar (2023-02-30 does not). */
export function isCalendarDate(d: string | null | undefined): boolean {
  if (!d || !ISO_PARTIAL_DATE.test(d)) return false;
  if (d.length < 10) return true;
  const [y, m, day] = d.split('-').map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, day));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === day;
}
/** Later than `today` at the date's own precision (a year is in the future only when the year has not begun). */
export function isFutureDate(d: string, today = new Date().toISOString().slice(0, 10)): boolean {
  return d > today.slice(0, d.length);
}

// ------------------------------------------------------------------ countries and jurisdictions
/** Two capital letters (the Incident Map's shape rule). */
export const COUNTRY_SHAPE = /^[A-Z]{2}$/;
/** An assigned ISO 3166-1 alpha-2 code. */
export const isIsoCountry = (c: unknown): boolean => typeof c === 'string' && COUNTRY_SHAPE.test(c) && iso.isValid(c);
/** Jurisdiction codes the platform uses besides countries: the European Union and "international". */
export const NON_COUNTRY_JURISDICTIONS = ['EU', 'INT'] as const;
/** A country or one of the platform's jurisdiction codes; ISO 3166-2 sub-national codes (US-CA, DE-BY) when `subnational`. */
export function isJurisdiction(c: unknown, o: { subnational?: boolean } = {}): boolean {
  if (typeof c !== 'string') return false;
  if ((NON_COUNTRY_JURISDICTIONS as readonly string[]).includes(c) || isIsoCountry(c)) return true;
  return !!o.subnational && /^[A-Z]{2}-[A-Z0-9]{1,3}$/.test(c) && isIsoCountry(c.slice(0, 2));
}

// ------------------------------------------------------------------ vocabularies
export type Vocab = readonly string[] | ReadonlySet<string> | Readonly<Record<string, unknown>>;
export function inVocab(v: unknown, vocab: Vocab): boolean {
  if (typeof v !== 'string') return false;
  if (vocab instanceof Set) return vocab.has(v);
  if (Array.isArray(vocab)) return vocab.includes(v);
  return Object.prototype.hasOwnProperty.call(vocab, v);
}

// ------------------------------------------------------------------ web addresses
export interface UrlRules {
  /** Refuse local and private host names and addresses (the platform's fetching rule, core/url.ts). Default false. */
  publicHostsOnly?: boolean;
  /** Longest accepted address (with publicHostsOnly, default 2000). */
  max?: number;
}
/**
 * An absolute http(s) address without a user name or password, normalised by the URL parser; null otherwise. Without
 * options it is the Incident Map's rule (any host); with `publicHostsOnly` it is the fetching rule of core/url.ts.
 */
export function httpUrl(v: unknown, o: UrlRules = {}): string | null {
  if (o.publicHostsOnly) return publicHttpUrl(v, o.max);
  if (typeof v !== 'string') return null;
  if (o.max != null && v.trim().length > o.max) return null;
  try { const u = new URL(v.trim()); return (u.protocol === 'http:' || u.protocol === 'https:') && !u.username && !u.password ? u.toString() : null; } catch { return null; }
}
/** Why an address is refused, for reports (null when it is accepted). */
export function urlProblem(v: unknown): 'not_a_url' | 'scheme' | 'credentials' | null {
  if (typeof v !== 'string' || !v.trim()) return 'not_a_url';
  let u: URL;
  try { u = new URL(v.trim()); } catch { return 'not_a_url'; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return 'scheme';
  if (u.username || u.password) return 'credentials';
  return null;
}

// ------------------------------------------------------------------ record checks
export type IssueCheck = 'missing_required' | 'missing_optional' | 'invalid_date' | 'invalid_country' | 'invalid_url' | 'unknown_value' | 'no_source' | 'no_licence' | 'outdated' | 'never_checked';
export type Severity = 'error' | 'warning' | 'info';
export interface Issue { check: IssueCheck; field: string | null; detail: string; severity: Severity }

export interface FieldRule {
  /** missing → error when required, info when optional (counted for completeness). */
  required?: boolean;
  kind?: 'text' | 'date' | 'country' | 'jurisdiction' | 'url' | 'list';
  /** Controlled vocabulary of a code or list field. */
  vocab?: Vocab;
  /** Only checked when this returns true for the row (e.g. a field required for some statuses only). */
  when?: (row: Record<string, unknown>) => boolean;
}
export type RecordSpec = Record<string, FieldRule>;

/** Every problem of one row against a dataset's field rules. Values are checked as stored; nothing is corrected. */
export function checkRecord(row: Record<string, unknown>, spec: RecordSpec): Issue[] {
  const out: Issue[] = [];
  for (const [field, r] of Object.entries(spec)) {
    if (r.when && !r.when(row)) continue;
    const v = row[field];
    if (isBlank(v)) {
      out.push(r.required ? { check: 'missing_required', field, detail: `${field} is empty`, severity: 'error' } : { check: 'missing_optional', field, detail: `${field} is empty`, severity: 'info' });
      continue;
    }
    const values = Array.isArray(v) ? v : [v];
    if (r.vocab) for (const x of values) if (!inVocab(x, r.vocab)) out.push({ check: 'unknown_value', field, detail: `${field}: "${String(x).slice(0, 60)}" is not in the vocabulary`, severity: 'error' });
    if (r.kind === 'date' && !(typeof v === 'string' && isCalendarDate(v))) out.push({ check: 'invalid_date', field, detail: `${field}: "${String(v).slice(0, 30)}" is not a date (YYYY, YYYY-MM or YYYY-MM-DD)`, severity: 'error' });
    if (r.kind === 'country') for (const x of values) if (!isIsoCountry(x)) out.push({ check: 'invalid_country', field, detail: `${field}: "${String(x).slice(0, 12)}" is not an assigned ISO 3166-1 alpha-2 code`, severity: 'error' });
    if (r.kind === 'jurisdiction') for (const x of values) if (!isJurisdiction(x, { subnational: true })) out.push({ check: 'invalid_country', field, detail: `${field}: "${String(x).slice(0, 12)}" is not a country (ISO 3166-1), sub-national (ISO 3166-2), EU or INT code`, severity: 'error' });
    if (r.kind === 'url') for (const x of values) { const p = urlProblem(x); if (p) out.push({ check: 'invalid_url', field, detail: `${field}: ${p === 'credentials' ? 'contains a user name or password' : p === 'scheme' ? 'not an http(s) address' : 'not a web address'}`, severity: 'error' }); }
  }
  return out;
}

/** Required fields among `spec` (for completeness). */
export const requiredOf = (spec: RecordSpec) => Object.entries(spec).filter(([, r]) => r.required).map(([f]) => f);
export const optionalOf = (spec: RecordSpec) => Object.entries(spec).filter(([, r]) => !r.required).map(([f]) => f);

/** Completeness of one row: complete, missing a required field, or missing an optional one (field lists kept). */
export function completeness(row: Record<string, unknown>, spec: RecordSpec): { value: 'complete' | 'missing_required' | 'missing_optional'; required: string[]; optional: string[] } {
  const active = Object.entries(spec).filter(([, r]) => !r.when || r.when(row));
  const required = active.filter(([f, r]) => r.required && isBlank(row[f])).map(([f]) => f);
  const optional = active.filter(([f, r]) => !r.required && isBlank(row[f])).map(([f]) => f);
  return { value: required.length ? 'missing_required' : optional.length ? 'missing_optional' : 'complete', required, optional };
}

export interface Readiness { ready: boolean; blocking: Issue[]; warnings: Issue[] }
/**
 * Publication readiness from the issues of a row plus its evidence facts: no error, at least one source, and (when the
 * dataset asks for one) a licence. Readiness is advice for an editor; each dataset's own publish rules still decide.
 */
export function publicationReadiness(issues: Issue[], o: { sources?: number; licence?: string | null; licenceRequired?: boolean } = {}): Readiness {
  const all = [...issues];
  if (o.sources !== undefined && o.sources < 1) all.push({ check: 'no_source', field: null, detail: 'no source is recorded', severity: 'error' });
  if (o.licenceRequired && isBlank(o.licence)) all.push({ check: 'no_licence', field: 'licence', detail: 'no licence is recorded', severity: 'warning' });
  const blocking = all.filter((i) => i.severity === 'error');
  return { ready: !blocking.length, blocking, warnings: all.filter((i) => i.severity === 'warning') };
}
