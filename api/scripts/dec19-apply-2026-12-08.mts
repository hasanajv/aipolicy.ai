// Applies owner decision 19 of 8 Dec 2026 (docs/prompts/OWNER-DECISIONS-2026-12-08.md, decision 19 with its corrections):
// the remaining held sets, decided by the decision-17 panel (judges A and B, a tie-breaker on a tie; no tie arose), and
// this month's (December 2026) monthly-update approval, delegated by the owner to Claude for these items only.
//
//   npx tsx scripts/dec19-apply-2026-12-08.mts --db <DATABASE_URL> [--dry] [--report <file.json>]
//
// Input: data/research-2026-12/adjudication/dec19-final.jsonl (221 decisions), data/law-provisions/release-dec19.json
// (4 laws added to the Law Provision Matrix for the state duties), data/state-duties/release-dec19/ (10 duties and their
// delivery records).
//
// How it writes (each database's own functions, so trails, versions, holds and the activity log are kept):
//   - observatory records, reject: rejectByDecision (kept, never deleted) and their holds decided 'rejected'.
//   - observatory records, publish: the panel's fixes through applyCheckCorrections (a record version naming the decision),
//     then publishByOwnerDecision (approval basis owner_decision: labelled "not yet reviewed by a person") and the holds
//     decided 'published'.
//   - records the monthly run-stamp gate refuses (collected without a run stamp after their database's first release):
//     one December 2026 monthly update is opened for exactly those databases (startRun), cancelled before any step runs
//     (no collection: it only carries the adopted items), the owner's approval of each database is recorded through the
//     normal approval function (decideDataset) by the account that stands for the owner's delegation, with the note
//     "approved by Claude under owner decision 19 (owner: approvals by the owner start with the January 2027 update)";
//     then the panel's items, and only those, are adopted into that update (adoptIntoRun) and published as above. The
//     approval is recorded before the adoption so that the approval function publishes nothing itself (it would publish
//     as a person's review); the outcome of each approval is then completed with what was published under it.
//   - Law Provision Matrix: importRelease (the matrix never creates a law record: each law has its Law & Standards
//     record), then every cell approved on the basis first_release_ai_checked (a newly imported law is its own first
//     release, migration 363) by the AI-check account, naming the two judges' verdicts; then the law's first release closes.
//   - state duties: the release step (stateDutiesImport), then each duty and its delivery record approved on the basis
//     owner_decision_batch (decision 19), naming the verdicts.
//   - afterwards the review list and the search index are brought in step.
// Idempotent: an item already in its final state is left as it is.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../src/db.js';
import { openDb } from '../src/open-db.js';
import { audit } from '../src/admin/auth.js';
import '../src/modules/datasets/index.js';
import { observatory } from '../src/modules/observatory/registry.js';
import { applyCheckCorrections, cleanValue, loadRecord, publishByOwnerDecision, rejectByDecision, ObservatoryError } from '../src/modules/observatory/store.js';
import type { FullRecord, ObservatoryDef, ObsSource } from '../src/modules/observatory/types.js';
import { decideHold } from '../src/modules/publishing/holds.js';
import { adoptIntoRun, gateVerdict } from '../src/modules/publishing/monthly-gate.js';
import { DECISION_RELAXED_ITEMS, DECISION_RELAXED_REQUIRED } from '../src/modules/observatory/template-summary.js';
import { importRelease, decideCells, type Release } from '../src/modules/datasets/law-provisions/store.js';
import { aiCheckAccount, FIRST_RELEASE_ACCOUNT } from '../src/modules/verification/ai-check-account.js';
import { decideDuties } from '../src/modules/datasets/state-duties/store.js';
import { decideDelivery } from '../src/modules/datasets/state-duties/delivery.js';
import { stateDutiesImport } from '../src/jobs/state-duties-release.js';
import { startRun, requestCancel, tickMonthlyUpdate } from '../src/jobs/monthly-update.js';
import { decideDataset } from '../src/jobs/monthly-update-approve.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const API = path.resolve(HERE, '..');
const ADJ = 'data/research-2026-12/adjudication';
const REL = `${ADJ}/dec19-final.jsonl`;
const MATRIX = 'data/law-provisions/release-dec19.json';
const DUTIES = 'data/state-duties/release-dec19';
const TODAY = '2026-12-08';
const DECISION = 'owner decision 19 of 8 Dec 2026';
export const ACTOR = 'import (owner decision 19, 8 Dec 2026: panel of two independent judges; approved by Claude, AI model, for the December 2026 update)';
const PUBLISHER = 'Decision 19 publication';   // a bulk actor (ends in "publication"): never a person's review
const STAFF_LOG = { id: null as unknown as string, name: ACTOR };
const APPROVER = 'Owner decision 19 of 8 December 2026: approved by Claude (AI model) after a panel of two independent judges; owner: approvals by the owner start with the January 2027 update';
const NOTE = 'approved by Claude under owner decision 19 (owner: approvals by the owner start with the January 2027 update)';
const DELEGATE = { email: 'owner-decision-19@aipolicy.invalid', name: 'Claude (AI model): December 2026 monthly approval delegated by the owner (decision 19)' };
const EXPECT = { decisions: 221 };

interface Fix { field: string; value?: any; quote?: string; url?: string; source?: string; fields?: string[]; law?: string; article?: string; title?: string; source_type?: string }
interface Decision { id: string; dataset: string; set: string; decision: 'publish' | 'reject'; basis: string; reason: string; reason_b?: string; fixes: Fix[]; line: number }
/** After the panel: what the publication checklist (a blocking rule of the system, never bypassed) showed in a test run
 *  on a copy of the database. Two records get the missing value their own source states; fourteen incidents have no
 *  official primary source and so end rejected with that reason (owner: every item ends published or rejected). */
const NO_OFFICIAL = 'Not published: the publication checklist requires at least one official primary source (a public body\'s own publication or the AI developer\'s own report) for an incident that names an organisation, a blocking rule of the system. This record cites only the MITRE ATLAS knowledge base';
const AFTER_CHECKLIST: Record<string, { reject?: string; fixes?: Fix[] }> = {
  'SI-0382F49F': { reject: `${NO_OFFICIAL}; the official reference ATLAS lists (a US Attorney's Office press release) could not be opened from here (bot check) and names the convicted private individual, so it is not added.` },
  'SI-058BAAD6': { reject: `${NO_OFFICIAL} and security vendors' research blogs (CrowdStrike, Zscaler).` },
  'SI-099868B6': { reject: `${NO_OFFICIAL}; its references are press articles.` },
  'SI-3224AEF3': { reject: `${NO_OFFICIAL} and a security vendor's research blog (Palo Alto Networks Unit 42).` },
  'SI-3E51DFF3': { reject: `${NO_OFFICIAL} and Microsoft's security blog (Microsoft is not the developer of the misused model).` },
  'SI-46647F4C': { reject: `${NO_OFFICIAL} and a security vendor's research blog (CrowdStrike).` },
  'SI-74233E82': { reject: `${NO_OFFICIAL} and a security vendor's research blog (Sysdig).` },
  'SI-97DF408D': { reject: `${NO_OFFICIAL}; its one reference is a press article.` },
  'SI-A8BAF751': { reject: `${NO_OFFICIAL} and a security vendor's research blog (ReversingLabs).` },
  'SI-B0454C79': { reject: `${NO_OFFICIAL} and a security vendor's research blog (Check Point).` },
  'SI-BD3DB078': { reject: `${NO_OFFICIAL}; its references are a vendor blog and incident databases.` },
  'SI-D2D234FE': { reject: `${NO_OFFICIAL}; ATLAS lists no reference.` },
  'SI-E4435B71': { reject: `${NO_OFFICIAL}; its reference is an academic paper.` },
  'SI-FA077AED': { reject: `${NO_OFFICIAL}, the impersonated company's notice and a security vendor's blog (Postmark, Snyk).` },
  'SF-727ADDAE': { fixes: [{ field: 'published_on', value: '2025-08', quote: 'Applicable from August 2025' }, { field: 'date_basis', value: 'stated_in_document' },
    { field: 'date_evidence', value: 'The document states "Applicable from August 2025" and no publication date; the date shown is that stated month (the PDF file\'s creation date, February 2025, is not used).' }] },
  'AM-CDA296BD': { fixes: [{ field: 'source_role', url: 'https://www.gov.uk/government/news/statement-from-roger-taylor-chair-ofqual', value: 'establishes_status' }] },
};
const REJECT_TAIL = ' The panel found the record accurate to its source; it is kept unpublished, never deleted, and can be reopened once an official source is added. Decided under owner decision 19 (every item ends published or rejected with a reason).';
const readFinal = (): Decision[] => fs.readFileSync(path.join(API, REL), 'utf8').split('\n').map((l, i) => [l, i + 1] as const).filter(([l]) => l.trim()).map(([l, line]) => {
  const d = { ...JSON.parse(l), line } as Decision;
  const a = AFTER_CHECKLIST[d.id];
  if (a?.reject) return { ...d, decision: 'reject', basis: `${d.basis}; then the publication checklist`, reason: `${a.reject}${REJECT_TAIL}` };
  if (a?.fixes) return { ...d, basis: `${d.basis}; the value the checklist found missing, from the record's own source`, fixes: [...d.fixes, ...a.fixes] };
  return d;
});
const provenanceOf = (d: Decision) => `${DECISION}; ${REL} line ${d.line}; ${d.basis}`;
const sha = (f: string) => crypto.createHash('sha256').update(fs.readFileSync(path.join(API, f))).digest('hex');
const canon = (v: unknown) => JSON.stringify(v ?? null);
const norm = (u: string) => u.replace(/\/$/, '');

export interface Outcome { id: string; dataset: string; line: number; decision: string; before: string; after: string; changed: string[]; fixes: string[]; adopted_run?: number; note?: string }

/** The panel's fixes as a patch of the record (every fix gets a disposition; a fix with none stops the run). */
async function buildPatch(db: Db, def: ObservatoryDef, d: Decision, cur: FullRecord) {
  const fieldOf = (n: string) => def.fields.find((f) => f.name === n);
  const fields: Record<string, unknown> = {};
  let sources: ObsSource[] | null = null;
  const src = () => (sources ??= cur.sources.map((s) => ({ ...s })));
  const done: string[] = [];
  const notes: string[] = [];
  const setField = (name: string, v: unknown) => {
    const fd = fieldOf(name);
    if (!fd) throw new Error(`${d.id}: ${name} is not a field of ${def.dataset}`);
    fields[name] = v == null ? null : cleanValue(fd, v);
  };
  const addSource = (s: Partial<ObsSource> & { url: string }) => {
    if (!(def as any).sourceTypes?.[s.source_type!]) throw new Error(`${d.id}: source type ${s.source_type} is not one of ${def.dataset}`);
    const have = src().find((x) => norm(x.url) === norm(s.url));
    if (have) { Object.assign(have, { ...s, position: have.position }); return 'updated'; }
    src().push({ role: 'supporting', ...s, position: src().length } as ObsSource);
    return 'added';
  };
  for (const f of d.fixes) {
    switch (f.field) {
      case 'weights_access': case 'country': case 'check_status': case 'published_on': case 'date_basis': case 'date_evidence':
        setField(f.field, f.value);
        if (f.quote) notes.push(`${f.field}: "${f.quote}"`);
        done.push(`${f.field} = ${f.value}`); break;
      case 'summary_replace': {
        const [from, to] = f.value as [string, string];
        const s = String(fields.summary ?? cur.summary ?? '');
        if (!s.includes(from)) { if (s.includes(to)) { done.push('summary: already reworded'); break; } throw new Error(`${d.id}: summary does not contain "${from}"`); }
        setField('summary', s.replace(from, to)); done.push('summary reworded'); break; }
      case 'summary_append': {
        const s = String(fields.summary ?? cur.summary ?? '');
        if (!s.includes(f.value)) setField('summary', [s, f.value].filter(Boolean).join(' '));
        done.push('summary: official address noted'); break; }
      case 'editor_note': notes.push(String(f.value)); done.push('editor note'); break;
      case 'copy_from': {
        const other = (await loadRecord(db, def, f.value)) as any;
        if (!other) throw new Error(`${d.id}: ${f.value} not found`);
        for (const k of f.fields ?? []) setField(k, other[k]);
        done.push(`${(f.fields ?? []).join(', ')} as on ${f.value} (${(f.fields ?? []).map((k) => other[k]).join(', ')})`); break; }
      case 'add_source': done.push(`source ${addSource(f.value)}: ${f.value.url}`); break;
      case 'source_type': {
        const s = src().find((x) => norm(x.url) === norm(f.url!));
        if (!s) throw new Error(`${d.id}: source ${f.url} not found`);
        s.source_type = f.value; done.push(`source ${f.url} typed ${f.value}`); break; }
      case 'source_role': {
        const s = src().find((x) => norm(x.url) === norm(f.url!));
        if (!s) throw new Error(`${d.id}: source ${f.url} not found`);
        s.role = f.value; done.push(`source ${f.url} marked ${f.value}`); break; }
      case 'channel': setField('channel', f.value); done.push('channel'); break;
      case 'channel_quote': {
        const s = src().find((x) => norm(x.url) === norm(f.source!));
        if (!s) throw new Error(`${d.id}: source ${f.source} not found`);
        s.source_type = 'official_register';
        notes.push(`Channel from the EDPB members list (${f.source}): "${f.value}".`);
        done.push('EDPB members list typed official_register'); break; }
      case 'legal': {
        setField('legal_basis_law', f.law); setField('legal_basis_article', f.article); setField('legal_basis_quote', f.quote);
        addSource({ url: f.url!, title: f.title, publisher: null as any, source_type: f.source_type ?? 'legal_text', role: 'supporting', quote: f.quote });
        done.push(`legal basis: ${f.law}, ${f.article}`); break; }
      default: throw new Error(`${d.id}: no disposition for the fix "${f.field}"`);
    }
  }
  if (def.dataset === 'where-to-turn') {
    // the route is complete: its hold reason is answered (kept in the check notes and the trail)
    if (cur.held_reason) { fields.held_reason = null; notes.push(`Earlier hold reason (answered): ${cur.held_reason}`); }
    const cn = [cur.check_notes, `Completed under ${DECISION} (panel of two independent judges): ${d.reason.slice(0, 600)}`].filter(Boolean).join('\n');
    setField('check_notes', cn);
  }
  if (sources && canon(sources) === canon(cur.sources)) sources = null;
  for (const k of Object.keys(fields)) if (canon(fields[k]) === canon(cur[k])) delete fields[k];
  return { fields, sources, done, notes };
}

async function applyObs(db: Db, d: Decision, dry: boolean, adopt: Map<string, string[]>, phase: 'first' | 'adopted', runId?: number): Promise<Outcome> {
  const def = observatory(d.dataset)!;
  if (!def) throw new Error(`${d.id}: unknown dataset ${d.dataset}`);
  const cur = await loadRecord(db, def, d.id);
  if (!cur) throw new Error(`${d.id}: not in the database`);
  const before = cur.state as string;
  const prov = provenanceOf(d);
  const holds = (await db.query<{ id: number; state: string }>(`SELECT id::int AS id, state FROM pub_holds WHERE subject_type = 'obs_records' AND subject_id = $1 ORDER BY id`, [d.id])).rows;
  const by = { name: ACTOR, staffId: null };
  const base = { id: d.id, dataset: d.dataset, line: d.line, decision: d.decision, before };

  if (d.decision === 'reject') {
    if (before === 'published') throw new Error(`${d.id}: published; a reject would need an unpublish with a reason`);
    let after = before === 'unpublished' || before === 'rejected' ? before : 'rejected';
    if (!dry) {
      if (before !== 'rejected' && before !== 'unpublished') {
        after = (await rejectByDecision(db, def, d.id, { by: ACTOR, reason: `Rejected by the panel of two independent judges (${DECISION}; not published, kept): ${d.reason}`, reference: prov })).state;
        await audit({ db }, STAFF_LOG, `rejected a candidate of the ${def.plural} observatory (panel, owner decision 19; kept, not deleted)`, d.id, { reason: d.reason.slice(0, 1500), line: d.line });
      }
      for (const h of holds) if (h.state === 'held') await decideHold(db, h.id, 'rejected', by, `Rejected by the panel (${prov}).`);
    }
    return { ...base, after, changed: [], fixes: [], note: d.reason.slice(0, 300) };
  }

  if (before === 'published') return { ...base, after: 'published', changed: [], fixes: ['already published'] };
  if (before !== 'candidate' && before !== 'in_review') throw new Error(`${d.id}: state ${before}`);
  const gate = await gateVerdict(db, def.dataset, d.id);
  if (gate && phase === 'first') {
    if (!('stampMissing' in gate)) throw new Error(`${d.id}: waits for monthly update #${(gate as any).run}, not adopted here`);
    adopt.set(d.dataset, [...(adopt.get(d.dataset) ?? []), d.id]);
  }
  const { fields, sources, done, notes } = await buildPatch(db, def, d, cur);
  const settle = `Decided by the panel of two independent judges (${prov}): published; approved by Claude under owner decision 19, not yet reviewed by a person.${notes.length ? ` ${notes.join(' ')}` : ''}`;
  if (!String(cur.editor_notes ?? '').includes(settle.slice(0, 120))) fields.editor_notes = [cur.editor_notes, settle].filter(Boolean).join('\n\n');
  const changed = [...Object.keys(fields).filter((k) => k !== 'editor_notes'), ...(sources ? ['sources'] : [])];
  if (gate && phase === 'first') return { ...base, after: dry ? 'to adopt' : before, changed, fixes: done, note: 'collected without a run stamp: adopted into the December 2026 update' };
  if (dry) return { ...base, after: 'published', changed, fixes: done };
  const note = `Fixes of the panel applied (${prov}). ${changed.length ? `Changed: ${changed.join(', ')}.` : 'No field changed.'} ${done.join('; ')}`.slice(0, 3900);
  if (Object.keys(fields).length || sources) await applyCheckCorrections(db, def, d.id, { fields, ...(sources ? { sources } : {}) }, ACTOR, note);
  try {
    await publishByOwnerDecision(db, def, d.id, { approver: APPROVER, publisher: PUBLISHER, checkedOn: TODAY,
      relaxRequired: DECISION_RELAXED_REQUIRED[def.dataset] ?? [], relaxItems: DECISION_RELAXED_ITEMS[def.dataset] ?? [],
      reference: `docs/prompts/OWNER-DECISIONS-2026-12-08.md, decision 19; ${REL} line ${d.line} (judges A and B agree)${runId ? `; monthly update #${runId} (December 2026), approved under decision 19` : ''}`,
      note: `Published under owner decision 19 after the decision of the panel of two independent judges; approved by Claude (AI model), not yet reviewed by a person. ${prov}.` });
  } catch (e) {
    if (e instanceof ObservatoryError) return { ...base, after: before, changed, fixes: done, note: `not published: ${e.code} ${JSON.stringify((e.extra as any)?.open ?? e.extra)}` };
    throw e;
  }
  for (const h of holds) if (h.state === 'held') await decideHold(db, h.id, 'published', by, `Published under owner decision 19 (${prov}); not yet reviewed by a person.`);
  await audit({ db }, STAFF_LOG, `published a candidate of the ${def.plural} observatory (panel, owner decision 19; not yet reviewed by a person)`, d.id, { fields: changed, line: d.line, run: runId ?? null });
  return { ...base, after: 'published', changed, fixes: done, ...(runId ? { adopted_run: runId } : {}) };
}

/** The account that stands for the owner's delegation of the December 2026 approval (cannot sign in). */
async function delegateAccount(db: Db) {
  const r = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password, active, account_kind) VALUES ($1, $2, 'super_admin', '!', false, false, 'person')
    ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, active = false, password_hash = '!' RETURNING id`, [DELEGATE.email, DELEGATE.name])).rows[0]!;
  return { id: r.id, name: DELEGATE.name, role: 'super_admin' as const };
}

/** The December 2026 update for the adopted items: opened for these databases only and closed before any step runs. */
async function decemberRun(db: Db, datasets: string[], log: (s: string) => void) {
  const mine = (await db.query<{ id: number; status: string }>(`SELECT id::int AS id, status FROM mu_runs WHERE requested_by = $1 ORDER BY id DESC LIMIT 1`, [DELEGATE.name])).rows[0];
  if (mine && ['completed', 'partial', 'failed', 'cancelled'].includes(mine.status)) return mine.id;
  const { run, created } = mine ? { run: { id: mine.id }, created: false } : await startRun(db, { by: DELEGATE.name, datasets, startPaused: true });
  if (!mine && !created) throw new Error(`another monthly update (#${run.id}) is open; not touched`);
  log(`monthly update #${run.id} opened for ${datasets.join(', ')} (December 2026; carries the adopted items only)`);
  await requestCancel(db, run.id, `${DELEGATE.name}: no collection; the update carries the items adopted under owner decision 19`);
  for (let i = 0; i < 5; i++) {
    await tickMonthlyUpdate(db, { cfg: {} as any, mail: null }, { budgetMs: 5_000 });
    const s = (await db.query<{ status: string }>(`SELECT status FROM mu_runs WHERE id = $1`, [run.id])).rows[0]!.status;
    if (s === 'cancelled') return run.id;
  }
  throw new Error(`monthly update #${run.id} did not close`);
}

async function applyMatrix(db: Db, dry: boolean, log: (s: string) => void) {
  const rel = JSON.parse(fs.readFileSync(path.join(API, MATRIX), 'utf8')) as Release & { laws: any[] };
  if (dry) return { laws: rel.laws.map((l) => l.law.key), cells: rel.laws.reduce((n, l) => n + l.cells.length, 0) };
  const imp = await importRelease(db, rel, { kind: 'system', name: ACTOR });
  if (imp.laws_skipped.length || imp.cells_refused.length) throw new Error(`matrix import: ${JSON.stringify({ skipped: imp.laws_skipped, refused: imp.cells_refused }).slice(0, 1500)}`);
  const staff = await aiCheckAccount(db);
  const actor = { kind: 'ai_check' as const, name: FIRST_RELEASE_ACCOUNT.name, staffId: staff.id };
  const bSha = sha(`${ADJ}/dec19-judge-B.jsonl`), aSha = sha(`${ADJ}/dec19-judge-A.jsonl`);
  const out: Record<string, { approved: number; skipped: string[] }> = {};
  for (const L of rel.laws) {
    const rows = (await db.query<{ id: string; provision_key: string; state: string; value: string }>(`SELECT id::text AS id, provision_key, state, value FROM lpm_cells WHERE law_id = $1`, [L.law.key])).rows;
    let n = 0; const skipped: string[] = [];
    for (const c of L.cells) {
      const row = rows.find((r) => r.provision_key === c.provision);
      if (!row) { skipped.push(`${c.provision}: not imported`); continue; }
      if (row.state === 'published') { n++; continue; }
      if (row.value !== c.value) { skipped.push(`${c.provision}: differs from the release`); continue; }
      const ref = `file:${ADJ}/dec19-judge-A.jsonl#sha256=${aSha.slice(0, 16)}+${ADJ}/dec19-judge-B.jsonl#sha256=${bSha.slice(0, 16)}#LPM:${L.law.key}/${c.provision}`;
      const r = await decideCells(db, [row.id], 'approve', actor, `First release of a law added under ${DECISION}: coded from the saved official text, quotation checked by program, confirmed by two independent AI judges (panel of decision 17); approved for the December 2026 update under decision 19.`, { approvalRef: ref });
      n += r.done; if (!r.done) skipped.push(`${c.provision}: refused by the gate or the guard`);
    }
    await audit({ db }, { id: staff.id, name: FIRST_RELEASE_ACCOUNT.name }, `AI Law Provision Matrix: first-release approval of a law added under owner decision 19 (${n} cells)`, L.law.key, { release: rel.release, basis: 'first_release_ai_checked', approved: n, skipped });
    if (n === L.cells.length) await db.query(`UPDATE lpm_laws SET first_release_open = false, first_release_closed_at = now(), first_release_closed_by = $2 WHERE id = $1 AND first_release_open`, [L.law.key, `first-release approval of ${rel.release} (owner decision 19)`]);
    out[L.law.key] = { approved: n, skipped };
    log(`matrix ${L.law.key}: ${n}/${L.cells.length} cells published${skipped.length ? `; not: ${skipped.join('; ')}` : ''}`);
  }
  return { import: imp, laws: out };
}

async function applyDuties(db: Db, dry: boolean, finals: Decision[], log: (s: string) => void) {
  const dir = path.join(API, DUTIES);
  const file = JSON.parse(fs.readFileSync(path.join(dir, 'duties.json'), 'utf8'));
  const publish = new Set(finals.filter((d) => d.dataset === 'state-duties' && d.decision === 'publish').map((d) => d.id));
  const ids: string[] = file.duties.map((x: any) => x.id);
  for (const id of ids) if (!publish.has(id)) throw new Error(`${id}: in the release file but not decided publish`);
  if (dry) return { duties: ids.length };
  const imp = await stateDutiesImport(db, { duties: path.join(dir, 'duties.json'), places: path.join(dir, 'search-places.json'), delivery: path.join(dir, 'delivery.json') }, ACTOR);
  const actor = { kind: 'owner_decision' as const, name: APPROVER };
  const refOf = (id: string) => `${REL} line ${finals.find((d) => d.id === id)!.line} (judges A and B agree); ${DECISION}`;
  const pending = (await db.query<{ id: string }>(`SELECT id FROM sd_duties WHERE id = ANY($1::text[]) AND state = 'candidate'`, [ids])).rows.map((r) => r.id);
  const duties = await decideDuties(db, pending, 'approve', actor, undefined, { approvalRefs: Object.fromEntries(pending.map((id) => [id, refOf(id)])) });
  const del = (await db.query<{ id: string; duty_id: string }>(`SELECT id::text AS id, duty_id FROM sd_delivery WHERE duty_id = ANY($1::text[]) AND state = 'candidate'`, [ids])).rows;
  const delivery = await decideDelivery(db, del.map((r) => r.id), 'approve', actor, undefined, { approvalRefs: Object.fromEntries(del.map((r) => [r.id, refOf(r.duty_id)])) });
  for (const id of duties.done) await audit({ db }, STAFF_LOG, 'published a duty on the state (owner decision 19; panel of two independent judges)', id, { ref: refOf(id) });
  log(`state duties: ${duties.done.length} published, refused ${JSON.stringify(duties.refused)}; delivery records ${delivery.done.length} published, refused ${JSON.stringify(delivery.refused)}`);
  return { import: { release: imp.release, duties: Object.fromEntries(Object.entries(imp.duties as any).filter(([, v]) => typeof v === 'number')), delivery: Object.fromEntries(Object.entries(imp.delivery as any).filter(([, v]) => typeof v === 'number')) }, duties, delivery };
}

export async function applyDecision19(db: Db, o: { log?: (s: string) => void; dry?: boolean } = {}) {
  const log = o.log ?? (() => {});
  const dry = !!o.dry;
  const finals = readFinal();
  if (finals.length !== EXPECT.decisions || new Set(finals.map((x) => x.id)).size !== EXPECT.decisions) throw new Error(`expected ${EXPECT.decisions} unique decisions, found ${finals.length}`);
  if (finals.some((d) => d.decision !== 'publish' && d.decision !== 'reject')) throw new Error('an undecided line (tie) in the final file');
  const obs = finals.filter((d) => observatory(d.dataset));
  const out: Outcome[] = [];
  const adopt = new Map<string, string[]>();
  for (const d of obs) { const r = await applyObs(db, d, dry, adopt, 'first'); out.push(r); log(`${d.id}: ${d.decision} ${r.before} → ${r.after}${r.changed.length ? ` (${r.changed.join(', ')})` : ''}${r.note ? ` [${r.note}]` : ''}`); }
  // the December 2026 update: approval recorded, then exactly the panel's items adopted and published
  const approvals: Record<string, unknown> = {};
  let runId: number | null = null;
  if (adopt.size) {
    const datasets = [...adopt.keys()].sort();
    if (dry) { for (const [ds, ids] of adopt) approvals[ds] = { would_adopt: ids.length }; }
    else {
      runId = await decemberRun(db, datasets, log);
      const staff = await delegateAccount(db);
      for (const ds of datasets) {
        const cur = (await db.query<{ decision: string }>(`SELECT decision FROM mu_dataset_approvals WHERE run_id = $1 AND dataset = $2`, [runId, ds])).rows[0];
        if (!cur) await decideDataset(db, runId, ds, 'approve', staff, `${NOTE}. Items: the ${adopt.get(ds)!.length} records the decision-19 panel decided to publish, adopted into this update right after this approval (${REL}).`);
        const n = await adoptIntoRun(db, ds, adopt.get(ds)!, runId);
        log(`${ds}: approval recorded for monthly update #${runId}; ${n} item(s) adopted`);
      }
      for (const d of obs.filter((x) => adopt.get(x.dataset)?.includes(x.id))) {
        const r = await applyObs(db, d, false, adopt, 'adopted', runId);
        const i = out.findIndex((x) => x.id === d.id); out[i] = r;
        log(`${d.id}: publish (adopted into #${runId}) ${r.before} → ${r.after}${r.note ? ` [${r.note}]` : ''}`);
      }
      for (const ds of datasets) {
        const items = adopt.get(ds)!;
        const published = out.filter((x) => items.includes(x.id) && x.after === 'published').map((x) => x.id);
        const left = out.filter((x) => items.includes(x.id) && x.after !== 'published').map((x) => ({ id: x.id, reason: x.note ?? '' }));
        await db.query(`UPDATE mu_dataset_approvals SET outcome = outcome || $3::jsonb WHERE run_id = $1 AND dataset = $2`, [runId, ds,
          JSON.stringify({ adopted_after_approval: items.length, published_under_decision_19: published, left_in_review: left, basis: `${DECISION}: ${REL}` })]);
        approvals[ds] = { run: runId, adopted: items.length, published: published.length, left };
      }
    }
  }
  const matrix = await applyMatrix(db, dry, log);
  const duties = await applyDuties(db, dry, finals, log);
  return { outcomes: out, run: runId, approvals, matrix, duties };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const arg = (name: string) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
  const dry = process.argv.includes('--dry');
  const url = arg('--db') ?? process.env.DATABASE_URL;
  if (!url) { console.error('Give the database with --db or DATABASE_URL.'); process.exit(2); }
  let db: Db | undefined;
  for (let i = 0; ; i++) {
    try { db = await openDb(url); break; } catch (e: any) { if (e?.code !== 'pglite_locked' || i > 900) throw e; await new Promise((r) => setTimeout(r, 2000)); }
  }
  try {
    const finals = readFinal();
    const ids = finals.map((x) => x.id);
    const one = async (sql: string, p: unknown[] = []) => (await db!.query<any>(sql, p)).rows;
    const countsOf = async () => ({
      obs: await one(`SELECT dataset, state, count(*)::int AS n FROM obs_records WHERE dataset = ANY($1::text[]) GROUP BY 1, 2 ORDER BY 1, 2`, [[...new Set(finals.map((x) => x.dataset))]]),
      file_records: await one(`SELECT state, count(*)::int AS n FROM obs_records WHERE id = ANY($1::text[]) GROUP BY 1 ORDER BY 1`, [ids]),
      holds_still_held: (await one(`SELECT count(*)::int AS n FROM pub_holds WHERE subject_id = ANY($1::text[]) AND state = 'held'`, [ids]))[0].n,
      lpm_cells: await one(`SELECT state, count(*)::int AS n FROM lpm_cells GROUP BY 1 ORDER BY 1`),
      sd_duties: await one(`SELECT state, count(*)::int AS n FROM sd_duties GROUP BY 1 ORDER BY 1`),
      sd_delivery: await one(`SELECT state, count(*)::int AS n FROM sd_delivery GROUP BY 1 ORDER BY 1`),
      runs: await one(`SELECT id::int AS id, status, requested_by FROM mu_runs ORDER BY id`),
      approvals: await one(`SELECT run_id::int AS run_id, dataset, decision, staff_name, note FROM mu_dataset_approvals ORDER BY run_id, dataset`),
    });
    if (!dry) { const { migrate } = await import('../src/migrate.js'); const applied = await migrate(db); if (applied.length) console.log(`migrations applied: ${applied.join(', ')}`); }
    const before = await countsOf();
    const res = await applyDecision19(db, { log: (s) => console.log(s), dry });
    const after: Record<string, unknown> = {};
    if (!dry) {
      const step = async (name: string, f: () => Promise<unknown>) => { try { after[name] = await f(); } catch (e) { after[name] = { error: (e as Error).message.slice(0, 300) }; } };
      await step('review_tasks', async () => { const { syncReview } = await import('../src/modules/review/sync.js'); await syncReview(db!, 'dec19-apply'); return { ok: true }; });
      await step('search', async () => { const { runSearchSync } = await import('../src/jobs/search-sync.js'); await runSearchSync(db!, 'dec19-apply'); return { ok: true }; });
    }
    const counts = await countsOf();
    const out = res.outcomes;
    const totals = { publish: out.filter((x) => x.decision === 'publish').length, published: out.filter((x) => x.decision === 'publish' && x.after === 'published').length,
      decided_publish_not_published: out.filter((x) => x.decision === 'publish' && x.after !== 'published').map((x) => `${x.id}: ${x.after} (${x.note ?? ''})`),
      reject: out.filter((x) => x.decision === 'reject').length, rejected: out.filter((x) => x.decision === 'reject' && (x.after === 'rejected' || x.after === 'unpublished')).length,
      by_set: out.reduce((m: Record<string, number>, x) => { const d = finals.find((f) => f.id === x.id)!; const k = `${d.set} ${x.decision} → ${x.after}`; m[k] = (m[k] ?? 0) + 1; return m; }, {}) };
    const report = { date: TODAY, dry, actor: ACTOR, input: REL, totals, run: res.run, approvals: res.approvals, matrix: res.matrix, duties: res.duties, after, counts_before: before, counts, outcomes: out };
    console.log(JSON.stringify({ totals, run: res.run, approvals: res.approvals, matrix: res.matrix, duties: res.duties, after, counts }, null, 1));
    if (arg('--report')) fs.writeFileSync(arg('--report')!, JSON.stringify(report, null, 1) + '\n');
  } finally { await db!.close?.(); }
}
