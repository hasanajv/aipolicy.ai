// Jurisdiction crosswalk and sub-national resolver (docs/DATA-SCIENCE-REVIEW.md, finding 3; collection rule C2).
//
// The platform stores countries as ISO 3166-1 alpha-2 plus two aipolicy codes (EU, INT). Researchers join country data on
// ISO alpha-3 (World Bank WDI, OECD, V-Dem `country_text_id`) or numeric codes, so the crosswalk adds those. Research files
// write the sub-national level as free text ("California (state)", "Oregon (state court)"); `resolveJurisdiction` reads
// such text into an ISO 3166-2 code where it can, and says so when it cannot. Nothing is guessed: an unmatched text
// stays unresolved. Internal tooling; changes no data.
import { createRequire } from 'node:module';
import { COUNTRIES } from '../../countries.js';
import { SUBDIVISIONS } from './subdivisions-data.js';

const require = createRequire(import.meta.url);
const iso: { alpha2ToAlpha3(c: string): string | undefined; alpha2ToNumeric(c: string): string | undefined } = require('i18n-iso-countries');

/** The 27 EU member states (since 1 February 2020). */
export const EU_MEMBERS: ReadonlySet<string> = new Set(['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE']);

export interface CrosswalkRow {
  code: string; iso3: string | null; iso_numeric: string | null; name: string; kind: string;
  un_m49_region: string; un_m49_subregion: string; eu_member: boolean;
}

/** One row per jurisdiction in scope (api/src/countries.ts), in its order. EU and INT have no ISO alpha-3 or numeric code. */
export function crosswalkRows(): CrosswalkRow[] {
  return COUNTRIES.map((c) => ({
    code: c.code,
    iso3: c.kind === 'country' ? iso.alpha2ToAlpha3(c.code) ?? null : null,
    iso_numeric: c.kind === 'country' ? iso.alpha2ToNumeric(c.code) ?? null : null,
    name: c.name, kind: c.kind, un_m49_region: c.region, un_m49_subregion: c.subregion, eu_member: EU_MEMBERS.has(c.code),
  }));
}

let byCode: Map<string, CrosswalkRow> | null = null;
/** ISO alpha-3 of an aipolicy country code (null for EU, INT and unknown codes). */
export function iso3Of(code: unknown): string | null {
  if (typeof code !== 'string') return null;
  byCode ??= new Map(crosswalkRows().map((r) => [r.code, r]));
  return byCode.get(code)?.iso3 ?? null;
}

export type Level = 'national' | 'subnational' | 'local' | 'supranational' | 'international';
export interface Resolved {
  country: string | null;
  /** ISO 3166-2 code, when the text names a first-level subdivision we hold. */
  subdivision: string | null;
  level: Level | null;
  /** True when the text could not be read; the record keeps its free text. */
  unresolved: boolean;
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
let subIndex: Map<string, Map<string, string>> | null = null;
function subdivisionsOf(country: string): Map<string, string> {
  if (!subIndex) {
    subIndex = new Map();
    for (const [code, name] of SUBDIVISIONS) {
      const cc = code.slice(0, 2);
      if (!subIndex.has(cc)) subIndex.set(cc, new Map());
      for (const n of name.split(/\s*[;,]\s*/)) if (n) subIndex.get(cc)!.set(fold(n), code);
    }
  }
  return subIndex.get(country) ?? new Map();
}
const NATIONAL_ALIASES: Record<string, string[]> = { US: ['united states', 'us', 'usa', 'united states of america'], GB: ['united kingdom', 'uk'], EU: ['european union', 'eu'] };
const SUBCODE = /^([A-Z]{2})-[A-Z0-9]{1,3}$/;

/**
 * Read a record's country code and free-text jurisdiction ("California (state)", "United States (federal)",
 * "New York (New York City only)", "US-CA") into a level and, where possible, an ISO 3166-2 code.
 */
export function resolveJurisdiction(country: unknown, text: unknown): Resolved {
  const cc = typeof country === 'string' && country.trim() ? country.trim().toUpperCase() : null;
  const t = typeof text === 'string' && text.trim() && text.trim().toLowerCase() !== 'none' ? text.trim() : null;
  const base = (lvl: Level | null): Resolved => ({ country: cc, subdivision: null, level: lvl, unresolved: false });
  const countryLevel: Level | null = cc === 'EU' ? 'supranational' : cc === 'INT' ? 'international' : cc ? 'national' : null;
  if (!t) return base(countryLevel);
  const m = SUBCODE.exec(t.toUpperCase());
  if (m) return { country: cc ?? m[1]!, subdivision: t.toUpperCase(), level: 'subnational', unresolved: false };
  const head = fold(t.split('(')[0]!);
  const paren = fold((/\(([^)]*)\)/.exec(t)?.[1]) ?? '');
  if (!cc) return { country: null, subdivision: null, level: null, unresolved: true };
  const nationalNames = new Set([...(NATIONAL_ALIASES[cc] ?? []), fold(COUNTRIES.find((c) => c.code === cc)?.name ?? ''), 'federal']);
  if (nationalNames.has(head)) return base(countryLevel);
  const sub = subdivisionsOf(cc).get(head);
  if (sub) return { country: cc, subdivision: sub, level: /\bcity\b|\bcounty\b|\bmunicipal/.test(paren) ? 'local' : 'subnational', unresolved: false };
  return { country: cc, subdivision: null, level: null, unresolved: true };
}
