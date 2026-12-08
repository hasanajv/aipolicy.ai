// Decides the two Law & Standards round 2 items that the import held (owner, 8 Dec 2026: "as you think is best").
//
//   npx tsx scripts/law-r2-holds-apply-2026-12-08.mts --db <DATABASE_URL> [--dry] [--skip-post] [--report <file.json>]
//
// Input: data/research-2026-12/p3-law-standards/deep-r2-law-standards.jsonl lines 1 and 14 (both held by the import,
// deep-r2-law-standards-import.json; kept as pending proposals).
//   (a) line 1, the draft European AI standards EN 18228, EN 18229-1 to -8 and EN 18285: it overlaps the published
//       umbrella record 6be7665f ("Harmonised standards for the AI Act (CEN-CENELEC JTC 21), incl. prEN 18286"). No new
//       record is created. The proposal becomes an update of 6be7665f and is applied with intel/records.ts applyProposal
//       (monthly run gate, the record's new version naming the proposal, its sources stored as evidence and linked to the
//       version). The umbrella's title, kind and status stay; what line 1 adds goes into the summary, the detailed summary
//       and the fields the record left empty. The round 2 line's own fields are kept on the proposal (extras.merged_from).
//       The actor's name starts with "import", so the record is labelled "not yet reviewed by a person".
//   (b) line 14, the NIST AI agent standards initiative: out of scope. rejectProposal (kept, unpublished, never deleted).
// Each decision writes an activity-log line (admin_audit). Afterwards the review list and the search index are synced.
// Idempotent: a proposal already decided is left as it is.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../src/db.js';
import { openDb } from '../src/open-db.js';
import { audit } from '../src/admin/auth.js';
import { applyProposal, rejectProposal } from '../src/intel/records.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FILE = 'data/research-2026-12/p3-law-standards/deep-r2-law-standards.jsonl';
export const ACTOR = 'import (law-standards round 2 holds, owner decision 8 Dec 2026: not yet reviewed by a person)';
const STAFF = { id: null as unknown as string, name: ACTOR };
const UMBRELLA = '6be7665f-e831-485f-a4fa-bdf68657900a';
const MERGE = '1f7acfa0-f7ed-4f6c-8428-ab1c56110e18';   // line 1
const OUT = '084843d3-c0e9-42d5-a910-b815da06fc16';     // line 14
const MERGE_NOTE = 'merged into 6be7665f (owner decision, 8 Dec 2026)';
const OUT_NOTE = 'out of scope (owner decision, 8 Dec 2026)';

const line = (n: number) => JSON.parse(fs.readFileSync(path.resolve(HERE, '..', FILE), 'utf8').split('\n')[n - 1]!);
const sentence = (s: string) => s.trim().replace(/\s+/g, ' ');

/** What line 1 adds to the umbrella record: sentences appended, and only fields the record leaves empty. */
function mergePatch(cur: Record<string, any>) {
  const add = sentence('On 18 November 2026 the JTC 21 secretariat reported that further drafts are moving to new numbers and titles: EN 18228 (AI risk management), the EN 18229 series in eight parts on AI system requirements (datasets, bias, logging, transparency, human oversight, accuracy, robustness, cybersecurity) and EN 18285 (conformity assessment). These are still drafts; the stage of each is not given on the page.');
  const detail = sentence('Source note: jtc21.eu is the website of the JTC 21 secretariat, which states that its content does not represent the opinion of the EU or of CEN-CENELEC; the CEN-CENELEC work programme was not reachable, so the stage of each draft was not read. The same site (14 October 2026) reports that EN 18286 was published in July 2026 and that the amended standardisation request runs until 28 February 2027.');
  const patch: Record<string, unknown> = {};
  const summary = String(cur.summary ?? '').trim();
  if (!summary.includes(add)) patch.summary = `${summary}${summary ? ' ' : ''}${add}`;
  const sd = String(cur.summary_detail ?? '').trim();
  if (!sd.includes(detail)) patch.summary_detail = `${sd}${sd ? ' ' : ''}${detail}`;
  const empty = (v: unknown) => v == null || v === '';
  if (empty(cur.main_obligations)) patch.main_obligations = 'Voluntary: applying a harmonised standard whose reference is cited in the Official Journal gives a presumption of conformity with the AI Act requirements it covers. The drafts EN 18228, EN 18229-1 to -8 and EN 18285 give none until they are adopted and cited.';
  if (empty(cur.responsibilities)) patch.responsibilities = 'CEN-CENELEC Joint Technical Committee 21 (JTC 21)';
  if (empty(cur.penalties)) patch.penalties = 'not applicable';
  return patch;
}

export interface Outcome { proposal: string; line: number; decision: string; before: string; after: string; record?: string; changed?: string[]; note: string }

export async function applyLawR2Holds(db: Db, o: { dry?: boolean } = {}) {
  const out: Outcome[] = [];
  const getP = async (id: string) => (await db.query<any>(`SELECT * FROM intel_proposals WHERE id = $1`, [id])).rows[0];

  // ---- (a) line 1: a new version of the umbrella record
  const l1 = line(1);
  const p1 = await getP(MERGE);
  if (!p1) throw new Error(`${MERGE}: proposal not found`);
  if (p1.title !== l1.title) throw new Error(`${MERGE}: title differs from line 1`);
  if (p1.status === 'approved' && p1.target_id === UMBRELLA) out.push({ proposal: MERGE, line: 1, decision: 'merge', before: p1.status, after: p1.status, record: UMBRELLA, note: 'already decided' });
  else {
    if (p1.status !== 'pending') throw new Error(`${MERGE}: status ${p1.status}, expected pending`);
    const rec = (await db.query<any>(`SELECT * FROM intel_records WHERE id = $1`, [UMBRELLA])).rows[0];
    if (!rec || rec.state !== 'published' || rec.deleted_at) throw new Error(`${UMBRELLA}: not a published record`);
    const patch = mergePatch(rec);
    const previous = Object.fromEntries(Object.keys(patch).map((k) => [k, rec[k] ?? null]));
    // the sources of line 1 as evidence for the summary (the round 2 line's field names are its own; on the umbrella the
    // quotes support the appended summary sentences and the detailed summary)
    const evidence = (p1.evidence as any[]).map((e) => ({ ...e, field: e.field === 'applicable_on' ? 'summary_detail' : 'summary' }));
    const provenance = `${FILE} line 1 and its independent check (${l1.check?.checked_by ?? 'independent check'}, ${l1.check?.date ?? '2026-12-08'}: ${l1.check?.status ?? 'uncertain'}; held only because it overlaps this record, not for a factual failure)`;
    const note = `${MERGE_NOTE}. Applied as a new version of ${UMBRELLA} from ${provenance}; no separate record created. Not yet reviewed by a person.`;
    if (!o.dry) {
      await db.query(`UPDATE intel_proposals SET action = 'update', target_id = $2, fields = $3::jsonb, previous = $4::jsonb, evidence = $5::jsonb,
          extras = coalesce(extras, '{}'::jsonb) || jsonb_build_object('merged_from', jsonb_build_object('action', action, 'fields', fields, 'evidence', evidence, 'decided', $6::text)) WHERE id = $1 AND status = 'pending'`,
        [MERGE, UMBRELLA, JSON.stringify(patch), JSON.stringify(previous), JSON.stringify(evidence), `${MERGE_NOTE}: the round 2 line's own fields, kept`]);
      const rid = await applyProposal(db, MERGE, { actor: ACTOR, automatic: true, publish: true, note });
      if (rid !== UMBRELLA) throw new Error(`applyProposal returned ${rid}`);
      await audit({ db }, STAFF, 'merged a held Law & Standards round 2 proposal into a published record as a new version (owner decision 8 Dec 2026; not yet reviewed by a person)', MERGE, { line: 1, file: FILE, record: UMBRELLA, fields: Object.keys(patch), reason: MERGE_NOTE });
    }
    out.push({ proposal: MERGE, line: 1, decision: 'merge', before: 'pending', after: o.dry ? 'pending' : 'approved', record: UMBRELLA, changed: Object.keys(patch), note: MERGE_NOTE });
  }

  // ---- (b) line 14: rejected, kept
  const l14 = line(14);
  const p14 = await getP(OUT);
  if (!p14) throw new Error(`${OUT}: proposal not found`);
  if (p14.title !== l14.title) throw new Error(`${OUT}: title differs from line 14`);
  if (p14.status === 'rejected') out.push({ proposal: OUT, line: 14, decision: 'reject', before: p14.status, after: p14.status, note: 'already decided' });
  else {
    if (p14.status !== 'pending') throw new Error(`${OUT}: status ${p14.status}, expected pending`);
    if (!o.dry) {
      await rejectProposal(db, OUT, ACTOR, `${OUT_NOTE}. ${FILE} line 14 (held by the import: ${l14.held_reason}); kept unpublished, never deleted.`);
      await audit({ db }, STAFF, 'rejected a held Law & Standards round 2 proposal (owner decision 8 Dec 2026; unpublished, kept)', OUT, { line: 14, file: FILE, reason: OUT_NOTE });
    }
    out.push({ proposal: OUT, line: 14, decision: 'reject', before: 'pending', after: o.dry ? 'pending' : 'rejected', note: OUT_NOTE });
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const arg = (name: string) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
  const url = arg('--db') ?? process.env.DATABASE_URL;
  if (!url) { console.error('Give the database with --db or DATABASE_URL.'); process.exit(2); }
  const dry = process.argv.includes('--dry');
  const db = await openDb(url);
  try {
    const count = async () => ({
      law_published: (await db.query<{ n: number }>(`SELECT count(*)::int n FROM intel_records WHERE state = 'published' AND deleted_at IS NULL`)).rows[0]!.n,
      proposals: (await db.query<{ status: string; n: number }>(`SELECT status, count(*)::int n FROM intel_proposals GROUP BY 1 ORDER BY 1`)).rows,
      open_hub_tasks: await db.query<{ n: number }>(`SELECT count(*)::int n FROM rev_tasks WHERE queue = 'hub_proposal' AND state <> 'resolved'`).then((r) => r.rows[0]!.n).catch(() => null),
    });
    const before = await count();
    const out = await applyLawR2Holds(db, { dry });
    const after: Record<string, unknown> = {};
    if (!dry && !process.argv.includes('--skip-post')) {
      const step = async (name: string, f: () => Promise<unknown>) => { try { after[name] = await f(); } catch (e) { after[name] = { error: (e as Error).message.slice(0, 300) }; } };
      await step('review_tasks', async () => { const { syncReview } = await import('../src/modules/review/sync.js'); await syncReview(db, 'law-r2-holds'); return { ok: true }; });
      await step('search', async () => { const { runSearchSync } = await import('../src/jobs/search-sync.js'); await runSearchSync(db, 'law-r2-holds'); return { ok: true }; });
    }
    const report = { date: '2026-12-08', dry, actor: ACTOR, input: FILE, before, after_counts: await count(), post: after, outcomes: out };
    console.log(JSON.stringify(report, null, 1));
    if (arg('--report')) fs.writeFileSync(arg('--report')!, JSON.stringify(report, null, 1) + '\n');
  } finally { await db.close?.(); }
}
