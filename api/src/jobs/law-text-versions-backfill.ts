// npm run provisions:backfill-versions [-- <seed file>] [--dry-run]
//
// The data move of "changes over time" (S2; migration 368; docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §2.3),
// as a RELEASE STEP (data-release step kind `text-versions-backfill`): the text versions of the coded laws come from a
// hand-checked seed file, api/data/law-provisions/text-versions/seed.json, never from SQL. This job reads and checks the
// file, adds the sha256 and size of each law's saved texts (api/data/law-provisions/texts/), and calls the database
// function lpm_versions_backfill, which does the whole move in one transaction and raises (so nothing is written) when
// its equality check fails. Idempotent: a second run adds nothing. Nothing is deleted; no AI.
//
// The seed: a JSON array, or an object with the array under `versions` (or `text_versions`, or `entries`). One entry
// per text version:
//   { law, slug, stage, text_form, current?, seq?, standing?, standing_reason?, standing_quote?, standing_url?,
//     standing_retrieved_at?, official_ref?, amending_act?, text_date?, text_date_basis?, effective_from?,
//     effective_from_basis?, effective_to?, effective_to_basis?, effective_quote?, effective_articles?, next_change_on?,
//     next_change_on_basis?, next_change_note?, next_change_url?, amendment_check_on?, amendment_check_result?,
//     amendment_check_note?, language?, language_note?, source_url?, source_note?, text_style?, retrieved_at?,
//     files?: [{ file_name, sha256?, bytes?, storage?, source_url?, retrieved_at? }] }
// `law` is the matrix key (lpm_laws.id; `law_id` and `key` are read too). A law with several entries marks exactly one
// "current": true.
// THE HAND-CHECKED SEED's OWN SHAPE is read as it is (package P1; no fact in it is changed): `id` "<law>@<slug>" gives the
// slug, `is_current` gives "current", an empty date ("") means "not established" (no date), and the text versions of
// `history_only_laws[]` are read with the others (their laws are not in the matrix, so they are listed and left alone). A
// date the seed gives without its basis is entered with the basis `person_entered` (the hand-checked seed is a person's
// entry; the report counts these, `date_bases_defaulted`). An earlier text the seed lists as planned without an official
// address cannot be a row (source_url is required): it is left out and listed (`not_registered`), never given another
// text's address. A file entry with a `dir` is checked against the file in that folder (sha256 and size). Dates are YYYY, YYYY-MM or YYYY-MM-DD, each with its basis (aip_date_basis). A law of the matrix that
// is not in the seed gets the default row "<law>@as-coded" and an open review task (the report lists it); a seed law that
// is not in the matrix is listed and left alone (the matrix never creates a law).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';

export const TEXT_VERSIONS_SEED_FILE = fileURLToPath(new URL('../../data/law-provisions/text-versions/seed.json', import.meta.url));
export const TEXTS_DIR = fileURLToPath(new URL('../../data/law-provisions/texts/', import.meta.url));
/** The api/ folder (a seed file's `dir` is written from the repository root: api/data/…). */
const API_ROOT = fileURLToPath(new URL('../../', import.meta.url));

export interface TextVersionSeedFile { file_name: string; sha256?: string; bytes?: number; storage?: 'repo' | 'evidence'; source_url?: string; retrieved_at?: string }
export interface TextVersionSeedEntry { law: string; slug: string; stage: 'draft' | 'adopted' | 'amended'; text_form: string; current?: boolean; seq?: number; files?: TextVersionSeedFile[]; [k: string]: unknown }
export interface BackfillReport { laws: number; cells: number; history_lines: number; text_versions_added: number; text_files_added: number; laws_not_in_seed: string[]; seed_laws_not_in_matrix: string[];
  ledger_current_rows: number; ledger_reconstructed_rows: number; ledger_withdrawn: number; history_states_not_rebuilt: number; cells_pointed_to_their_text: number; published_cells: number; published_cells_in_ledger: number; check: 'ok';
  not_registered?: { id: string; reason: string }[]; date_bases_defaulted?: number; ledger_mirror?: boolean }

const STAGES = ['draft', 'adopted', 'amended'], FORMS = ['official_journal', 'session_law_or_chaptered', 'code_as_published', 'official_consolidation', 'bill_print', 'gazette'];
const STANDINGS = ['never_law', 'draft_of_adopted_law', 'pending_draft', 'law', 'enacted_never_applied'];
const BASES = ['stated_in_document', 'official_announcement', 'publication_metadata', 'page_modified', 'repository_created', 'file_name', 'registry_entry', 'person_entered'];
const PARTIAL = /^[0-9]{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12][0-9]|3[01]))?)?$/;
const DATES = ['text_date', 'effective_from', 'effective_to', 'next_change_on'] as const;

/** Reads a seed and returns its entries with every problem found (nothing is written; an empty list of problems is required to run). */
export function readTextVersionSeed(input: unknown): { entries: TextVersionSeedEntry[]; problems: string[]; notRegistered: { id: string; reason: string }[]; basesDefaulted: number } {
  const list = Array.isArray(input) ? input : (input as any)?.versions ?? (input as any)?.text_versions ?? (input as any)?.entries;
  if (!Array.isArray(list)) return { entries: [], problems: ['the seed is not a list of text versions (an array, or { versions: [...] })'], notRegistered: [], basesDefaulted: 0 };
  // the text versions of the history-only laws (seed.json `history_only_laws[].text_versions`) are read with the others
  const extra = Array.isArray(input) ? [] : ((input as any)?.history_only_laws ?? []).flatMap((h: any) => (Array.isArray(h?.text_versions) ? h.text_versions.filter((t: any) => t && typeof t === 'object').map((t: any) => ({ law_id: h.law_id, ...t })) : []));
  const raw = [...list, ...extra];
  const problems: string[] = [], entries: TextVersionSeedEntry[] = [], ids = new Set<string>(), notRegistered: { id: string; reason: string }[] = [];
  let basesDefaulted = 0;
  raw.forEach((x: any, i: number) => {
    const fromId = typeof x?.id === 'string' && x.id.includes('@') ? x.id.split('@') : null;
    const e: TextVersionSeedEntry = { ...x, law: x?.law ?? x?.law_id ?? x?.key ?? fromId?.[0], slug: x?.slug ?? fromId?.slice(1).join('@') };
    if (e.current === undefined && typeof x?.is_current === 'boolean') e.current = x.is_current;
    delete (e as any).law_id; delete (e as any).key; delete (e as any).id; delete (e as any).is_current;
    // "" is the seed's way of saying "not established": no date
    for (const d of [...DATES, 'amendment_check_on', 'standing_retrieved_at', 'retrieved_at'] as const) if (e[d] === '') e[d] = null;
    for (const d of DATES) if (e[d] != null && e[`${d}_basis`] == null) { e[`${d}_basis`] = 'person_entered'; basesDefaulted++; }
    const at = `entry ${i + 1}${e.law ? ` (${e.law}@${e.slug ?? '?'})` : ''}`;
    if (typeof e.law !== 'string' || !/^[a-z0-9][a-z0-9-]{2,59}$/.test(e.law)) problems.push(`${at}: law is the matrix key of the law`);
    if (typeof e.slug !== 'string' || !/^[a-z0-9][a-z0-9.-]{1,59}$/.test(e.slug)) problems.push(`${at}: slug is lower-case letters, digits, dots and hyphens`);
    if (!STAGES.includes(e.stage)) problems.push(`${at}: stage is one of ${STAGES.join(', ')}`);
    if (!FORMS.includes(e.text_form)) problems.push(`${at}: text_form is one of ${FORMS.join(', ')}`);
    if (e.standing != null && !STANDINGS.includes(e.standing as string)) problems.push(`${at}: standing is one of ${STANDINGS.join(', ')}`);
    if (e.stage === 'amended' && !String(e.amending_act ?? '').trim()) problems.push(`${at}: an amended text names its amending act`);
    for (const d of DATES) {
      if (e[d] == null) continue;
      if (typeof e[d] !== 'string' || !PARTIAL.test(e[d] as string)) problems.push(`${at}: ${d} is YYYY, YYYY-MM or YYYY-MM-DD`);
      if (!BASES.includes(e[`${d}_basis`] as string)) problems.push(`${at}: ${d} needs ${d}_basis (one of ${BASES.join(', ')})`);
    }
    if (e.amendment_check_result != null && !['complete', 'not_completed'].includes(e.amendment_check_result as string)) problems.push(`${at}: amendment_check_result is complete or not_completed`);
    if (e.amendment_check_on != null && !/^\d{4}-\d{2}-\d{2}$/.test(String(e.amendment_check_on))) problems.push(`${at}: amendment_check_on is a full date`);
    for (const f of (Array.isArray(e.files) ? e.files : []) as (TextVersionSeedFile & { dir?: string })[]) {
      if (!f.dir || !f.sha256) continue;
      const facts = fileFacts(path.resolve(API_ROOT, '..', f.dir), f.file_name);
      if (!facts) problems.push(`${at}: saved text ${f.dir}/${f.file_name} is not there`);
      else if (facts.sha256 !== f.sha256 || (f.bytes != null && facts.bytes !== f.bytes)) problems.push(`${at}: saved text ${f.file_name} differs from the seed (sha256 or size)`);
    }
    const id = `${e.law}@${e.slug}`;
    if (ids.has(id)) problems.push(`${at}: listed twice`);
    ids.add(id);
    entries.push(e);
  });
  const byLaw = new Map<string, TextVersionSeedEntry[]>();
  for (const e of entries) byLaw.set(e.law, [...(byLaw.get(e.law) ?? []), e]);
  // a history-only law (seed `history_only_laws`) names no current text: its latest text (by seq) is the law's text
  for (const list of byLaw.values()) if (list.length > 1 && list.every((e) => e.matrix_role === 'history_only' && e.current !== true))
    list.reduce((a, b) => (Number(b.seq ?? 0) > Number(a.seq ?? 0) ? b : a)).current = true;
  for (const [law, list] of byLaw) if (list.length > 1 && list.filter((e) => e.current === true).length !== 1) problems.push(`${law}: ${list.length} text versions; exactly one must say "current": true`);
  for (const e of entries) if (!String(e.source_url ?? '').trim() && e.current !== true) notRegistered.push({ id: `${e.law}@${e.slug}`, reason: 'an earlier or later text without an official address in the seed (listed as planned); not registered' });
  return { entries, problems, notRegistered, basesDefaulted };
}

/** sha256 and size of a saved text; null when the file is not in the folder. */
function fileFacts(dir: string, name: string) {
  const f = path.join(dir, path.basename(name));
  if (!fs.existsSync(f)) return null;
  const b = fs.readFileSync(f);
  return { sha256: crypto.createHash('sha256').update(b).digest('hex'), bytes: b.length };
}

export class TextVersionSeedError extends Error { readonly code = 'text_version_seed'; constructor(message: string, readonly problems: string[] = []) { super(message); } }

/**
 * The release step. Reads the seed (a file, or entries given by a test), checks it, and runs the move.
 * Without a seed file it REFUSES (the ids of text versions are stable, so a default row is not written for every law by
 * accident) unless `allowMissingSeed` is set by a person who wants the default rows.
 */
export async function backfillTextVersions(db: Db, o: { seedFile?: string; seed?: unknown; textsDir?: string; by?: string; allowMissingSeed?: boolean; dryRun?: boolean } = {}): Promise<BackfillReport | { dry_run: true; entries: number; laws: number }> {
  const file = o.seedFile ?? TEXT_VERSIONS_SEED_FILE;
  let input: unknown = o.seed;
  if (input === undefined) {
    if (fs.existsSync(file)) input = JSON.parse(fs.readFileSync(file, 'utf8'));
    else if (o.allowMissingSeed) input = [];
    else throw new TextVersionSeedError(`The text-versions seed is not there yet (${file}). The move waits for it: nothing was written.`);
  }
  const { entries, problems, notRegistered, basesDefaulted } = readTextVersionSeed(input);
  if (problems.length) throw new TextVersionSeedError(`The text-versions seed has ${problems.length} problem(s); nothing was written: ${problems.slice(0, 12).join('; ')}`, problems);
  // the saved texts of each law's CURRENT text (lpm_laws.texts), unless the seed lists the files itself
  const dir = o.textsDir ?? TEXTS_DIR;
  const laws = (await db.query<{ id: string; texts: string[] | null }>(`SELECT id, texts FROM lpm_laws`)).rows;
  const textsOf = new Map(laws.map((l) => [l.id, l.texts ?? []]));
  // a text of a law of the matrix that the seed gives no official address cannot be a row (source_url is required): left
  // out and listed; a seed law that is not in the matrix is passed on, so that the move lists it
  const skip = new Set(notRegistered.map((x) => x.id));
  const kept = entries.filter((e) => !(skip.has(`${e.law}@${e.slug}`) && textsOf.has(e.law)));
  entries.splice(0, entries.length, ...kept);
  const notRegisteredHere = notRegistered.filter((x) => textsOf.has(x.id.split('@')[0]!));
  const missingFiles: string[] = [];
  const perLaw = new Map<string, number>();
  for (const e of entries) perLaw.set(e.law, (perLaw.get(e.law) ?? 0) + 1);
  for (const e of entries) {
    const isCurrent = e.current === true || perLaw.get(e.law) === 1;
    const files: TextVersionSeedFile[] = e.files ?? (isCurrent ? (textsOf.get(e.law) ?? []).map((file_name) => ({ file_name })) : []);
    e.files = files.map((f) => {
      if (f.sha256 && f.bytes != null) return f;
      const facts = (f.storage ?? 'repo') === 'repo' ? fileFacts(dir, f.file_name) : null;
      if (!facts) { missingFiles.push(`${e.law}@${e.slug}: ${f.file_name}`); return f; }
      return { ...f, ...facts };
    }).filter((f) => f.sha256 && f.bytes != null);
  }
  if (missingFiles.length) throw new TextVersionSeedError(`Saved text file(s) not found in ${dir}; nothing was written: ${missingFiles.slice(0, 12).join('; ')}`, missingFiles);
  if (o.dryRun) return { dry_run: true, entries: entries.length, laws: laws.length };
  const r = (await db.query<{ report: BackfillReport }>(`SELECT lpm_versions_backfill($1::jsonb, $2) AS report`, [JSON.stringify(entries), o.by ?? 'release step text-versions-backfill'])).rows[0]!.report;
  // P1: once every published cell is written in the ledger, the mirror check is switched on (migration 367 refuses the
  // switch otherwise; it is never switched off again). From then on every writer of lpm_cells goes through the ledger.
  const mirror = (await db.query<{ on: boolean; open: number }>(`SELECT ledger_mirror AS on, (SELECT count(*)::int FROM lpm_cells_unmirrored()) AS open FROM lpm_settings WHERE id`)).rows[0];
  if (mirror && !mirror.on && mirror.open === 0) await db.query(`UPDATE lpm_settings SET ledger_mirror = true WHERE id`);
  return { ...r, not_registered: notRegisteredHere, date_bases_defaulted: basesDefaulted, ledger_mirror: mirror ? mirror.on || mirror.open === 0 : false };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith('--'));
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const db = await openDb(loadConfig().databaseUrl);
  let code = 0;
  try {
    await migrate(db);
    console.log(JSON.stringify(await backfillTextVersions(db, { seedFile: file ? path.resolve(file) : undefined, dryRun: args.includes('--dry-run'), allowMissingSeed: args.includes('--allow-missing-seed'), by: 'npm run provisions:backfill-versions' }), null, 1));
  } catch (e) { console.error((e as Error).message); code = 1; } finally { await db.close(); }
  process.exit(code);
}
