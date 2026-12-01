// npm run provisions:approve-first-release -- --release <release.json> --confirmed <cells.json> [--confirm]
//
// First-release approval of the AI Law Provision Matrix (owner decision of 1 Dec 2026, docs/architecture/DECISIONS.md:
// "First-release approval delegated to the lead engineer"; docs/LAW-PROVISION-MATRIX.md §4a). ONLY for the first
// release: every later update or re-check is approved by a person in the admin.
//
// Approves a cell only when ALL of this holds; everything else stays "awaiting review":
//   1. the independent check lists it as confirmed (`agree: true`) with the same value as the cell;
//   2. the cell is a candidate and still exactly as the release file has it (nobody changed it since the import);
//   3. its quotation sits inside its cited article of the saved official text (the program check);
//   4. if the release marks it as changed after the independent check, the check file says `rechecked: true`.
// Without --confirm nothing is written (a dry run that prints what would happen).
// The approval is recorded under a dedicated staff account that cannot sign in, named so that every trail says what
// it was: "aipolicy first release — AI-checked". Each law gets an entry in the activity log.
import fs from 'node:fs';
import { loadConfig } from '../config.js';
import { openDb } from '../open-db.js';
import type { Db } from '../db.js';
import { audit } from '../admin/auth.js';
import { decideCells, releaseQuoteProblems, type Release } from '../modules/datasets/law-provisions/store.js';

export const FIRST_RELEASE_ACCOUNT = { email: 'first-release@aipolicy.invalid', name: 'aipolicy first release — AI-checked' };
export interface ConfirmedCell { law: string; provision_key: string; coder_value?: string; your_value?: string; agree?: boolean; rechecked?: boolean }

const blank = (v: unknown) => (v === '' ? null : v ?? null);
const same = (a: unknown, b: unknown) => JSON.stringify(blank(a)) === JSON.stringify(blank(b));
const sortKeys = (v: unknown): unknown => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, sortKeys((v as Record<string, unknown>)[k])])) : v);

export async function approveFirstRelease(db: Db, rel: Release, confirmed: ConfirmedCell[], opts: { confirm: boolean; textsDir?: URL | string }) {
  const misplaced = new Set(releaseQuoteProblems(rel, opts.textsDir).map((x) => `${x.law}/${x.provision}`));
  const changed = new Set(rel.changed_since_independent_check ?? []);
  const ok = new Map(confirmed.filter((c) => c.agree === true).map((c) => [`${c.law}/${c.provision_key}`, c]));
  const skipped: { cell: string; reason: string }[] = [];
  const approve: { id: string; law: string; cell: string }[] = [];
  for (const L of rel.laws) {
    const rows = (await db.query<any>(`SELECT id::text, provision_key, value, structured, articles, quote, quote_translation, note, state FROM lpm_cells WHERE law_id = $1`, [L.law.key])).rows;
    for (const c of L.cells) {
      const key = `${L.law.key}/${c.provision}`;
      const skip = (reason: string) => skipped.push({ cell: key, reason });
      const row = rows.find((r) => r.provision_key === c.provision);
      const chk = ok.get(key);
      if (!row) skip('not imported');
      else if (row.state !== 'candidate') skip(`state is "${row.state}"`);
      else if (!chk) skip('not confirmed by the independent check');
      else if ((chk.coder_value && chk.coder_value !== c.value) || (chk.your_value && chk.your_value !== c.value)) skip('the independent check confirmed a different value');
      else if (changed.has(key) && chk.rechecked !== true) skip('changed after the independent check and not re-checked');
      else if (misplaced.has(key)) skip('the quotation is not inside the cited article of the saved text');
      else if (row.value !== c.value || !same(row.articles, c.articles) || !same(row.quote, c.quote) || !same(row.quote_translation, c.translation) || !same(row.note, c.note) || !same(sortKeys(row.structured ?? {}), sortKeys(c.structured ?? {}))) skip('the cell differs from the release file (changed since the import)');
      else approve.push({ id: row.id, law: L.law.key, cell: key });
    }
  }
  const total = rel.laws.reduce((n, L) => n + L.cells.length, 0);
  if (!opts.confirm) return { dry_run: true, release: rel.release, cells: total, would_approve: approve.length, stay_in_review: skipped };
  const staff = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password, active) VALUES ($1, $2, 'reviewer', '!', false, false)
    ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, active = false, password_hash = '!' RETURNING id`, [FIRST_RELEASE_ACCOUNT.email, FIRST_RELEASE_ACCOUNT.name])).rows[0]!;
  const actor = { kind: 'person' as const, name: FIRST_RELEASE_ACCOUNT.name, staffId: staff.id };
  let done = 0;
  for (const L of rel.laws) {
    const ids = approve.filter((a) => a.law === L.law.key).map((a) => a.id);
    if (!ids.length) continue;
    const r = await decideCells(db, ids, 'approve', actor, `First release ${rel.release}: confirmed by the independent AI check and by the program check of the quotation; approved by the lead engineer under the owner's decision of 1 Dec 2026.`);
    done += r.done;
    await audit({ db }, { id: staff.id, name: FIRST_RELEASE_ACCOUNT.name }, `AI Law Provision Matrix: first-release approval (${r.done} cells)`, L.law.key,
      { release: rel.release, approved: r.done, left_in_review: skipped.filter((s) => s.cell.startsWith(L.law.key + '/')).map((s) => s.cell) });
  }
  return { dry_run: false, release: rel.release, cells: total, approved: done, stay_in_review: skipped };
}

const isMain = /law-provisions-approve-first-release\.(ts|js)$/.test(process.argv[1] ?? "");
if (isMain) {
  const arg = (n: string) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : undefined; };
  const release = arg('release'), confirmedFile = arg('confirmed');
  if (!release || !confirmedFile) { console.error('usage: provisions:approve-first-release -- --release <release.json> --confirmed <cells.json> [--confirm]'); process.exit(2); }
  const db = await openDb(loadConfig().databaseUrl);
  try {
    const r = await approveFirstRelease(db, JSON.parse(fs.readFileSync(release, 'utf8')) as Release, JSON.parse(fs.readFileSync(confirmedFile, 'utf8')) as ConfirmedCell[], { confirm: process.argv.includes('--confirm') });
    console.log(JSON.stringify(r, null, 1));
  } finally { await db.close(); }
}
