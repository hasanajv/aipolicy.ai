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
// it was: "aipolicy first release — AI-checked". Since migration 359 that account is of kind 'ai_check' (not a person),
// the approval's basis is 'first_release_ai_checked' and the database refuses it for a cell that was ever published, came
// in with a monthly run, was changed since its import (version > 1), or whose LAW's first release is closed
// (lpm_laws.first_release_open, migration 363: opened when the law is first imported, closed after its first approval
// run, never reopened; the first release is per law, so a newly coded law is a first release). Each cell's approval
// names the verdicts it rests on (approval_ref: the aip_verdicts ids of the imported independent check, migration 360, or
// the verdict file and its sha256 when the check is not imported yet), and each law's activity-log entry lists them.
import crypto from 'node:crypto';
import fs from 'node:fs';
import { loadConfig } from '../config.js';
import { openDb } from '../open-db.js';
import type { Db } from '../db.js';
import { audit } from '../admin/auth.js';
import { decideCells, releaseQuoteProblems, type Release } from '../modules/datasets/law-provisions/store.js';
import { aiCheckAccount, FIRST_RELEASE_ACCOUNT } from '../modules/verification/ai-check-account.js';

export { FIRST_RELEASE_ACCOUNT };
export interface ConfirmedCell { law: string; provision_key: string; coder_value?: string; your_value?: string; agree?: boolean; rechecked?: boolean }

const blank = (v: unknown) => (v === '' ? null : v ?? null);
const same = (a: unknown, b: unknown) => JSON.stringify(blank(a)) === JSON.stringify(blank(b));
const sortKeys = (v: unknown): unknown => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, sortKeys((v as Record<string, unknown>)[k])])) : v);

export async function approveFirstRelease(db: Db, rel: Release, confirmed: ConfirmedCell[], opts: { confirm: boolean; textsDir?: URL | string; checkFile?: { path: string; sha256: string } }) {
  const misplaced = new Set(releaseQuoteProblems(rel, opts.textsDir).map((x) => `${x.law}/${x.provision}`));
  const changed = new Set(rel.changed_since_independent_check ?? []);
  const afterLast = new Set((rel as { changed_after_last_check?: string[] }).changed_after_last_check ?? []);
  const ok = new Map(confirmed.filter((c) => c.agree === true).map((c) => [`${c.law}/${c.provision_key}`, c]));
  const skipped: { cell: string; reason: string }[] = [];
  const approve: { id: string; law: string; cell: string }[] = [];
  // The first release is PER LAW (migration 363; lead decision of 1 Dec 2026): a newly imported law is its own first
  // release; a law whose first release is closed is approved cell by cell by a person.
  const lawOpen = new Map((await db.query<{ id: string; first_release_open: boolean }>(`SELECT id, first_release_open FROM lpm_laws`)).rows.map((r) => [r.id, r.first_release_open]));
  for (const L of rel.laws) {
    const rows = (await db.query<any>(`SELECT id::text, provision_key, value, structured, articles, quote, quote_translation, note, state, run_id, first_published_at, version FROM lpm_cells WHERE law_id = $1`, [L.law.key])).rows;
    for (const c of L.cells) {
      const key = `${L.law.key}/${c.provision}`;
      const skip = (reason: string) => skipped.push({ cell: key, reason });
      const row = rows.find((r) => r.provision_key === c.provision);
      const chk = ok.get(key);
      if (!row) skip('not imported');
      else if (lawOpen.get(L.law.key) === false) skip('the first release of this law is closed: a person approves');
      else if (Number(row.version) > 1) skip('changed after its import: a person approves a change');
      else if (afterLast.has(key)) skip('changed by a lead decision after the last independent check: a person approves');
      else if (row.state !== 'candidate') skip(`state is "${row.state}"`);
      else if (row.first_published_at) skip('published before: a person decides');
      else if (row.run_id != null) skip(`came in with monthly update #${row.run_id}: a person decides`);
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
  const staff = await aiCheckAccount(db);
  const actor = { kind: 'ai_check' as const, name: FIRST_RELEASE_ACCOUNT.name, staffId: staff.id };
  // The verdicts each cell rests on: the imported independent check (aip_verdicts, pid lpm:<law>/<provision>).
  // The LATEST verdict of the cell (a re-check campaign supersedes the first check of a changed cell); only a confirmed one counts.
  // (A campaign may hold several verdicts of one cell, e.g. the blind check's task A and task B: all must be confirmed.)
  const verdictIds = async (cell: string) => {
    const rows = (await db.query<{ id: number; verdict: string; campaign_id: number }>(`SELECT v.id::int AS id, v.verdict, v.campaign_id::int AS campaign_id FROM aip_verdicts v JOIN aip_verify_campaigns c ON c.id = v.campaign_id
      WHERE v.pid = $1 AND c.target_id = 'law-provision-matrix' AND c.status = 'completed' ORDER BY c.checked_at DESC, c.id DESC, v.id`, [`lpm:${cell}`]).catch(() => ({ rows: [] as { id: number; verdict: string; campaign_id: number }[] }))).rows;
    const latest = rows.filter((r) => r.campaign_id === rows[0]?.campaign_id);
    return latest.length && latest.every((r) => r.verdict === 'confirmed') ? latest.map((r) => r.id) : [];
  };
  let done = 0;
  const closed: string[] = [];
  for (const L of rel.laws) {
    const cells = approve.filter((a) => a.law === L.law.key);
    if (!cells.length) continue;
    const refs: { cell: string; verdicts: number[] }[] = [];
    let n = 0;
    for (const a of cells) {
      const v = await verdictIds(a.cell);
      // The verdict the approval rests on: the imported check (aip_verdicts ids); else the confirmed entry as given
      // (its file and sha256 when read from a file, and the sha256 of the entry itself, so the trail names the exact verdict).
      const entry = ok.get(a.cell)!;
      const entrySha = crypto.createHash('sha256').update(JSON.stringify(sortKeys(entry))).digest('hex').slice(0, 16);
      const ref = v.length ? `aip_verdicts:${v.join(',')}` : `${opts.checkFile ? `file:${opts.checkFile.path}#sha256=${opts.checkFile.sha256}#` : 'confirmed-entry:'}${a.cell}#entry-sha256=${entrySha}`;
      const r = await decideCells(db, [a.id], 'approve', actor, `First release ${rel.release}: confirmed by the independent AI check and by the program check of the quotation; approved by the lead engineer under the owner's decision of 1 Dec 2026.`, { approvalRef: ref });
      n += r.done;
      refs.push({ cell: a.cell, verdicts: v });
    }
    done += n;
    await audit({ db }, { id: staff.id, name: FIRST_RELEASE_ACCOUNT.name }, `AI Law Provision Matrix: first-release approval (${n} cells)`, L.law.key,
      { release: rel.release, basis: 'first_release_ai_checked', approved: n, verdicts: refs, check_file: opts.checkFile ?? null, left_in_review: skipped.filter((s) => s.cell.startsWith(L.law.key + '/')).map((s) => s.cell) });
    // the law's first approval run closes its first release: every later cell or change is approved by a person
    if (n > 0) {
      await db.query(`UPDATE lpm_laws SET first_release_open = false, first_release_closed_at = now(), first_release_closed_by = $2 WHERE id = $1 AND first_release_open`, [L.law.key, `first-release approval of ${rel.release}`]);
      closed.push(L.law.key);
    }
  }
  return { dry_run: false, release: rel.release, cells: total, approved: done, laws_closed: closed, stay_in_review: skipped };
}

const isMain = /law-provisions-approve-first-release\.(ts|js)$/.test(process.argv[1] ?? "");
if (isMain) {
  const arg = (n: string) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : undefined; };
  const release = arg('release'), confirmedFile = arg('confirmed');
  if (!release || !confirmedFile) { console.error('usage: provisions:approve-first-release -- --release <release.json> --confirmed <cells.json> [--confirm]'); process.exit(2); }
  const db = await openDb(loadConfig().databaseUrl);
  try {
    const text = fs.readFileSync(confirmedFile);
    const sha256 = crypto.createHash('sha256').update(text).digest('hex');
    const r = await approveFirstRelease(db, JSON.parse(fs.readFileSync(release, 'utf8')) as Release, JSON.parse(text.toString('utf8')) as ConfirmedCell[],
      { confirm: process.argv.includes('--confirm'), checkFile: { path: confirmedFile, sha256 } });
    console.log(JSON.stringify(r, null, 1));
  } finally { await db.close(); }
}
