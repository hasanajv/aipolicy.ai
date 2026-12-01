// npm run state-duties:seed-places [-- <file>]
//
// Duties on the state (S3; migration 370): loads the declared search places from the hand-checked content file
// api/data/state-duties/release-1/search-places.json, as a RELEASE STEP (data-release step kind `state-duties-search-places`).
// The places are content, written with the first release; the schema does not wait for them. The database function
// sd_search_places_seed adds new places and brings existing ones up to date; it never deletes or retires a place.
// The file: a JSON array of places, or an object with the array under `places`:
//   { id, jurisdiction, unit_code, body, name, url, kind, language?, search_terms?: [], required?: true, duty_ids?: [], src_source_id?, note? }
// A place scoped to duties (duty_ids) is loaded AFTER those duties (package P7's importer); the function does not check the ids.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';

/** The file of a release: api/data/state-duties/release-1/search-places.json (a manifest step names its own `file`). */
export const SEARCH_PLACES_FILE = fileURLToPath(new URL('../../data/state-duties/release-1/search-places.json', import.meta.url));
export const PLACE_KINDS = ['official_gazette', 'government_site', 'regulator_site', 'parliament_record', 'eu_institution'] as const;
export interface SearchPlaceSeed { id: string; jurisdiction: string; unit_code: string; body: string; name: string; url: string; kind: (typeof PLACE_KINDS)[number]; language?: string; search_terms?: string[]; required?: boolean; duty_ids?: string[] | null; src_source_id?: string | null; note?: string | null }
export interface SearchPlacesReport { places_in_file: number; added: number; updated: number; not_in_file: string[]; by: string; without_address?: string[] }

export function readSearchPlaces(input: unknown): { places: SearchPlaceSeed[]; problems: string[] } {
  const raw = Array.isArray(input) ? input : (input as any)?.places;
  if (!Array.isArray(raw)) return { places: [], problems: ['the file is not a list of places (an array, or { places: [...] })'] };
  const problems: string[] = [], ids = new Set<string>();
  raw.forEach((p: any, i: number) => {
    const at = `place ${i + 1}${p?.id ? ` (${p.id})` : ''}`;
    if (typeof p?.id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{2,79}$/.test(p.id)) problems.push(`${at}: id is letters, digits, dots and hyphens`);
    else if (ids.has(p.id)) problems.push(`${at}: listed twice`);
    ids.add(p?.id);
    for (const k of ['jurisdiction', 'unit_code', 'body', 'name'] as const) if (typeof p?.[k] !== 'string' || !p[k].trim()) problems.push(`${at}: ${k} is required`);
    if (typeof p?.url !== 'string' || !/^https:\/\//.test(p.url)) problems.push(`${at}: url is an https address`);
    if (!(PLACE_KINDS as readonly string[]).includes(p?.kind)) problems.push(`${at}: kind is one of ${PLACE_KINDS.join(', ')} (official sources only)`);
    if (p?.duty_ids != null && (!Array.isArray(p.duty_ids) || p.duty_ids.some((t: unknown) => typeof t !== 'string' || !/^SD-/.test(t)))) problems.push(`${at}: duty_ids is a list of duty ids (SD-…)`);
    if (p?.search_terms != null && (!Array.isArray(p.search_terms) || p.search_terms.some((t: unknown) => typeof t !== 'string'))) problems.push(`${at}: search_terms is a list of words`);
  });
  return { places: raw as SearchPlaceSeed[], problems };
}

export class SearchPlacesSeedError extends Error { readonly code = 'search_places_seed'; constructor(message: string, readonly problems: string[] = []) { super(message); } }

export async function seedSearchPlaces(db: Db, o: { file?: string; places?: unknown; by?: string } = {}): Promise<SearchPlacesReport> {
  const file = o.file ?? SEARCH_PLACES_FILE;
  let input = o.places;
  if (input === undefined) {
    if (!fs.existsSync(file)) throw new SearchPlacesSeedError(`The search-places file is not there yet (${file}): nothing was written.`);
    input = JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  // A place the file declares without an address yet ("to be set by a person") cannot be searched and is not loaded; it
  // is listed in the report. It is never required for "no official notice found" while it is not a row.
  const raw = Array.isArray(input) ? input : (input as any)?.places;
  const without = Array.isArray(raw) ? raw.filter((p: any) => p && p.url == null && typeof p.id === 'string').map((p: any) => p.id as string) : [];
  if (without.length) input = raw.filter((p: any) => !(p && p.url == null && typeof p.id === 'string'));
  const { places, problems } = readSearchPlaces(input);
  if (problems.length) throw new SearchPlacesSeedError(`The search-places file has ${problems.length} problem(s); nothing was written: ${problems.slice(0, 12).join('; ')}`, problems);
  const report = (await db.query<{ report: SearchPlacesReport }>(`SELECT sd_search_places_seed($1::jsonb, $2) AS report`, [JSON.stringify(places), o.by ?? 'release step state-duties-search-places'])).rows[0]!.report;
  return without.length ? { ...report, without_address: without } : report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = process.argv.slice(2).find((a) => !a.startsWith('--'));
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const db = await openDb(loadConfig().databaseUrl);
  let code = 0;
  try { await migrate(db); console.log(JSON.stringify(await seedSearchPlaces(db, { file: file ? path.resolve(file) : undefined, by: 'npm run state-duties:seed-places' }), null, 1)); }
  catch (e) { console.error((e as Error).message); code = 1; } finally { await db.close(); }
  process.exit(code);
}
