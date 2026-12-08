// Applies the final decisions of the independent judges on the 90 held Algorithm Register records (9 register entries,
// algo_systems) and Impact Assessment candidates (81, obs_records/ia_assessments) — owner decision 17 of 8 Dec 2026: no
// human review queue; every held or candidate record gets a final publish/reject decision from independent judges.
//
//   npx tsx scripts/adjudication-apply-algorithm-register-2026-12-08.mts --db <DATABASE_URL> [--report <file.json>]
//
// Input: data/research-2026-12/adjudication/algorithm-register-final.jsonl (one decision per record; judges A and B plus
// the tie-breaker). No private individual's name is to be removed (redact_names is empty on every line; checked).
//
// How it writes (the platform's own functions, so trails, record versions and the activity log are kept):
//   Register entry (algo_systems; held = hidden with a "Held for the owner's review" reason):
//     - publish: the judges' status/notes fixes, then made public again (as admin/algorithms.ts unhide): algo_admin_log,
//       a record version (publishing/versions.ts recordVersion) whose reason carries the provenance, the activity log.
//       Register entries are never shown as individually reviewed (evidence/verification.ts deriveRegister: "not reviewed").
//     - reject: stays hidden (never deleted); the hold reason is replaced by the judges' rejection reason, so the entry is
//       no longer "held for the owner"; the old hold text is kept in the internal note; admin log, version, activity log.
//   Impact Assessment candidate (obs_records):
//     - publish: observatory/store.ts applyCheckCorrections (the judges' fixes: a trail line and a record version), then
//       publishByOwnerDecision by a bulk actor ending in "publication" (label "not yet reviewed by a person"), then the
//       hold (pub_holds) is decided 'published'.
//     - reject: observatory/store.ts rejectByDecision (state rejected with the reason; never deleted), hold decided 'rejected'.
//   Afterwards the unified review list (rev_tasks) and the search index are brought in step, so the admin review screens
//   no longer list these records as waiting for the owner.
// Idempotent: a record already in its final state is left as it is.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../src/db.js';
import { openDb } from '../src/open-db.js';
import { audit } from '../src/admin/auth.js';
import '../src/modules/datasets/index.js';
import { observatory } from '../src/modules/observatory/registry.js';
import { applyCheckCorrections, loadRecord, publishByOwnerDecision, rejectByDecision, ObservatoryError } from '../src/modules/observatory/store.js';
import type { ObsSource } from '../src/modules/observatory/types.js';
import { decideHold } from '../src/modules/publishing/holds.js';
import { recordVersion } from '../src/modules/publishing/versions.js';
import { currentSnapshot } from '../src/algorithms/store.js';
import { DECISION_RELAXED_ITEMS, DECISION_RELAXED_REQUIRED, TEMPLATE_MARK, templateSummary } from '../src/modules/observatory/template-summary.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REL = 'data/research-2026-12/adjudication/algorithm-register-final.jsonl';
const FINAL = path.resolve(HERE, '..', REL);
export const ACTOR = 'import (adjudication 2026-12-08, owner decision 17: independent judges, not yet reviewed by a person)';
const PUBLISHER = 'Adjudication 2026-12-08 publication';   // a bulk actor (ends in "publication"): never a person's review
const STAFF = { id: null as unknown as string, name: ACTOR };
const APPROVER = 'Owner decision 17 of 8 December 2026 (no human review queue: final decision of independent judges)';

interface Fix { field: string; value: unknown; quote?: string }
interface Decision { id: string; decision: 'publish' | 'reject'; basis: string; reason: string; fixes: Fix[]; redact_names: string[]; line: number }
const readFinal = (): Decision[] => fs.readFileSync(FINAL, 'utf8').split('\n').map((l, i) => [l, i + 1] as const).filter(([l]) => l.trim()).map(([l, line]) => ({ ...JSON.parse(l), line }));
const provenanceOf = (d: Decision) => `owner decision 17 of 8 Dec 2026; ${REL} line ${d.line}; ${d.basis}`;

// ------------------------------------------------------------------ Register entries (algo_systems)
/** The judges' notes fixes, written out (each is checked against the entry as it stands). */
const AR_NOTES: Record<string, { replace?: [string, string]; append?: string }> = {
  'AR-2AD73181D5': { replace: ['Lifecycle stage "Operate" but status "Delivery", and the description says "Not used in any production workflows"; coded in_development.',
    'The register gives lifecycle stage "Operate" and status "Delivery", but its description says the pipeline is "Not used in any production workflows"; the status is therefore recorded as not stated and the source wording is shown.'] },
  'AR-408ABDB1EE': { append: 'The city lists this tool as approved AI software that was never used; the department says it plans to use it. It is not recorded as in use.' },
  'AR-5C64E5B85B': { append: 'The record gives the phase \'Production\' but also says the service is not yet live (as published 2 December 2026) and describes a private beta with 556 users; the status is recorded as in development and the source phase is shown.' },
};
const AR_STATUS = new Set(['in_use', 'in_development', 'planned', 'pilot', 'decommissioned', 'not_stated']);

export interface Outcome { id: string; line: number; decision: string; before: string; after: string; changed: string[]; note?: string }

async function applyRegister(db: Db, d: Decision): Promise<Outcome> {
  const cur = (await db.query<any>(`SELECT id, status, notes, hidden_at, hidden_reason, internal_note, withdrawn_at, name_original FROM algo_systems WHERE id = $1`, [d.id])).rows[0];
  if (!cur) throw new Error(`${d.id}: not in the database`);
  const before = cur.hidden_at ? (/^Held for the owner/.test(cur.hidden_reason ?? '') ? 'held' : 'hidden') : 'listed';
  const prov = provenanceOf(d);
  if (d.decision === 'publish') {
    if (before === 'listed') return { id: d.id, line: d.line, decision: d.decision, before, after: before, changed: [], note: 'already in its final state' };
    const patch: Record<string, unknown> = {};
    for (const f of d.fixes) {
      if (f.field === 'status') { if (!AR_STATUS.has(String(f.value))) throw new Error(`${d.id}: unknown status ${f.value}`); if (cur.status !== f.value) patch.status = f.value; }
      else if (f.field === 'notes') {
        const n = AR_NOTES[d.id]; if (!n) throw new Error(`${d.id}: no notes plan written`);
        let text = String(cur.notes ?? '');
        if (n.replace && !text.includes(n.replace[1])) { if (text.split(n.replace[0]).length !== 2) throw new Error(`${d.id}: the notes sentence to replace was not found exactly once`); text = text.replace(n.replace[0], n.replace[1]); }
        if (n.append && !text.includes(n.append)) text = `${text} · ${n.append}`;
        if (text !== cur.notes) patch.notes = text;
      } else throw new Error(`${d.id}: no rule for a fix of ${f.field}`);
    }
    const settle = `Hold settled by the independent judges (${prov}): published. The hold read: ${cur.hidden_reason ?? ''}`;
    await db.transaction(async (tx) => {
      const sets = Object.keys(patch).map((k, i) => `${k} = $${i + 2}`);
      await tx.query(`UPDATE algo_systems SET ${[...sets, `hidden_at = NULL`, `hidden_by = NULL`, `hidden_reason = NULL`, `internal_note = concat_ws(E'\\n\\n', internal_note, $${sets.length + 2}::text)`, `updated_at = now()`].join(', ')} WHERE id = $1`,
        [d.id, ...Object.values(patch), settle.slice(0, 3000)]);
      if (Object.keys(patch).length) await tx.query(`INSERT INTO algo_admin_log (system_id, actor, action, note) VALUES ($1,$2,'edited',$3)`, [d.id, ACTOR,
        `Fixes of the independent judges (${prov}): ${d.fixes.map((f) => `${f.field} (source: "${String(f.quote ?? '').slice(0, 200)}")`).join('; ')}`.slice(0, 4000)]);
      await tx.query(`INSERT INTO algo_admin_log (system_id, actor, action, note) VALUES ($1,$2,'unhidden',$3)`, [d.id, ACTOR, `Published under owner decision 17 after the decision of the independent judges; not yet reviewed by a person (${prov}).`]);
      await recordVersion(tx, 'algo_systems', d.id, { by: ACTOR, origin: 'adjudication.register',
        reason: `Published under owner decision 17 (independent judges; not yet reviewed by a person). ${Object.keys(patch).length ? `Fixes: ${d.fixes.map((f) => `${f.field} = ${String(f.field === 'notes' ? '(sentence corrected)' : f.value)} [quote: "${String(f.quote ?? '').slice(0, 160)}"]`).join('; ')}. ` : 'No fixes. '}${prov}.`.slice(0, 3900) });
    });
    await audit({ db }, STAFF, 'published a held entry of the Global Algorithm Register (independent judges, owner decision 17; not yet reviewed by a person)', d.id, { name: cur.name_original, fields: Object.keys(patch), line: d.line, basis: d.basis });
    return { id: d.id, line: d.line, decision: d.decision, before, after: 'listed', changed: Object.keys(patch) };
  }
  // reject: stays hidden with the judges' reason
  const reason = `Rejected by the independent judges (owner decision 17 of 8 Dec 2026; not published, kept): ${d.reason}`.slice(0, 2000);
  if (cur.hidden_at && cur.hidden_reason === reason) return { id: d.id, line: d.line, decision: d.decision, before, after: 'rejected', changed: [], note: 'already in its final state' };
  const keep = cur.hidden_reason ? `Hold settled by the independent judges (${prov}): rejected. The hold read: ${cur.hidden_reason}` : null;
  await db.transaction(async (tx) => {
    await tx.query(`UPDATE algo_systems SET hidden_at = coalesce(hidden_at, now()), hidden_by = $2, hidden_reason = $3, internal_note = concat_ws(E'\\n\\n', internal_note, $4::text), updated_at = now() WHERE id = $1`,
      [d.id, ACTOR, reason, keep?.slice(0, 3000) ?? null]);
    await tx.query(`INSERT INTO algo_admin_log (system_id, actor, action, note) VALUES ($1,$2,'hidden',$3)`, [d.id, ACTOR, reason]);
    await recordVersion(tx, 'algo_systems', d.id, { by: ACTOR, origin: 'adjudication.register', reason: `${reason} (${prov})`.slice(0, 3900) });
  });
  await audit({ db }, STAFF, 'rejected a held entry of the Global Algorithm Register (independent judges, owner decision 17; kept hidden, not deleted)', d.id, { name: cur.name_original, reason: d.reason.slice(0, 1500), line: d.line });
  return { id: d.id, line: d.line, decision: d.decision, before, after: 'rejected', changed: ['hidden_reason'], note: d.reason.slice(0, 300) };
}

// ------------------------------------------------------------------ Impact Assessment candidates (obs_records)
const IA_FIELDS = new Set(['document_title', 'author_name', 'completion_status', 'completion_basis', 'completion_source_url', 'document_availability', 'document_url', 'document_language', 'assessed_on', 'assessment_type', 'type_basis', 'title', 'summary']);
const IBD = 'https://www.informatiebeveiligingsdienst.nl/collectieve-dpias/';
type SrcPlan = (s: ObsSource[], d: Decision, q: (field: string) => string | undefined) => ObsSource[];
const set = (list: ObsSource[], match: (s: ObsSource) => boolean, v: Partial<ObsSource>, what: string) => {
  const i = list.findIndex(match); if (i < 0) throw new Error(`source not found: ${what}`);
  list[i] = { ...list[i]!, ...v }; return list;
};
/** The judges' free-text source fixes, written out per record. */
const IA_SOURCES: Record<string, SrcPlan> = {
  'IA-C621C756': (s) => set(s, (x) => /February-2025-Relativity-PIA\.pdf$/.test(x.url), { url: 'https://www.ftc.gov/system/files/ftc_gov/pdf/Relativity-PIA.pdf', title: 'Federal Trade Commission Privacy Impact Assessment: Relativity (reviewed November 2025)', quote: 'Federal Trade Commission Privacy Impact Assessment Relativity Reviewed November 2025' }, 'FTC PIA'),
  'IA-56022EB6': (s) => set(s, (x) => x.url === 'https://www.dhs.gov/publication/systematic-alien-verification-entitlements-save-program',
    { title: 'Systematic Alien Verification for Entitlements (SAVE) Program, DHS/USCIS/PIA-006', publisher: 'U.S. Department of Homeland Security', source_type: 'assessment_document', role: 'supporting', quote: 'The SAVE Program is an online inter-governmental service' }, 'SAVE PIA'),
  'IA-CDE81FB6': (s) => {
    set(s, (x) => x.url === 'https://www.dhs.gov/publication/dhscbppia-051-automated-passport-control-apc-and-mobile-passport-control-mpc', { title: 'DHS/CBP/PIA-051 Mobile Passport Control (MPC)', publisher: 'U.S. Department of Homeland Security', source_type: 'assessment_document', role: 'supporting' }, 'MPC PIA');
    return set(s, (x) => x.url === 'https://www.dhs.gov/publication/global-enrollment-system-ges', { title: 'DHS/CBP/PIA-002 Global Enrollment System (GES)', publisher: 'U.S. Department of Homeland Security', source_type: 'assessment_document', role: 'supporting' }, 'GES PIA');
  },
  'IA-59A32852': (s, _d, q) => {
    set(s, (x) => x.position === 0 || x.url === 'https://algoritmes.overheid.nl/nl/algoritme/11953829', { role: 'establishes_status', quote: q('completion_status') }, 'register entry');
    return set(s, (x) => x.url === IBD, { role: 'supporting', title: 'Collective DPIA of the Informatiebeveiligingsdienst that the municipality says it used (could not be opened automatically)' }, 'IBD');
  },
  'IA-8DDD633E': (s, _d, q) => {
    set(s, (x) => x.url === 'https://algoritmes.overheid.nl/nl/algoritme/22664886', { role: 'establishes_status', quote: q('type_basis') }, 'register entry');
    return set(s, (x) => x.url.startsWith('https://gemeenteraad.weert.nl/'), { role: 'supporting', title: 'DPIA decision of the municipal executive, Gemeente Weert (address given in the register entry; not opened)' }, 'Weert');
  },
  'IA-6EE44612': (s, _d, q) => {
    set(s, (x) => x.url === 'https://algoritmes.overheid.nl/nl/algoritme/13499798', { role: 'establishes_status', quote: q('type_basis') }, 'register entry');
    return set(s, (x) => x.url.startsWith('https://gemeentebestuur.haarlem.nl/'), { role: 'supporting', title: 'Privacy impact assessment report, visitor parking, Gemeente Haarlem (address given in the register entry; not opened)' }, 'Haarlem');
  },
  'IA-747D9421': (s, _d, q) => {
    set(s, (x) => x.url.startsWith('https://git.laquadrature.net/'), { role: 'establishes_status', source_type: 'assessment_document', title: 'Analyse d\'impact sur la protection des données – SI Fraude (Pôle emploi, 30 juin 2021), copy published by La Quadrature du Net', quote: q('document_title'), language: 'fr' }, 'DPIA');
    return set(s, (x) => x.url.startsWith('https://www.data.gouv.fr/'), { role: 'supporting', source_type: 'other', title: 'Observatoire des Algorithmes Publics (ODAP) inventory entry: OCAPI - Contrôle ciblé DPFCI (civil-society inventory, not an official register)' }, 'ODAP');
  },
  'IA-CB0AEFD9': (s, _d, q) => {
    set(s, (x) => x.url.startsWith('https://www.gov.uk/algorithmic-transparency-records/'), { role: 'establishes_status', quote: q('type_basis') }, 'ATRS');
    return set(s, (x) => x.url.startsWith('https://www.gov.uk/government/consultations/'), { role: 'supporting', title: 'Consultation page: regulatory impact assessments of the Warm Home Discount policy (not the DPIA)' }, 'consultation');
  },
};
/** Fixes covered by a rule rather than a field write. */
const IA_DERIVED: Record<string, string> = { year: 'the year follows from assessed_on (date_key, set by the dataset\'s rule)', 'sources[document].role': 'source plan', 'sources[document].source_type': 'source plan', 'sources[odap].source_type': 'source plan (no "civil_society_inventory" type exists: kept "other", labelled in its title)', sources: 'source plan' };

async function applyImpact(db: Db, d: Decision): Promise<Outcome> {
  const def = observatory('impact-assessments')!;
  const cur = await loadRecord(db, def, d.id);
  if (!cur) throw new Error(`${d.id}: not in the database`);
  const before = cur.state as string;
  const prov = provenanceOf(d);
  const holds = (await db.query<{ id: number }>(`SELECT id::int AS id FROM pub_holds WHERE subject_type = 'obs_records' AND subject_id = $1 AND state = 'held' ORDER BY id`, [d.id])).rows;
  const by = { name: ACTOR, staffId: null };
  if (d.decision === 'reject') {
    if (before !== 'rejected') {
      await rejectByDecision(db, def, d.id, { by: ACTOR, reason: `Rejected by the independent judges (owner decision 17 of 8 Dec 2026): ${d.reason}`, reference: prov });
      await audit({ db }, STAFF, 'rejected a candidate of the Impact Assessments registry (independent judges, owner decision 17; kept, not deleted)', d.id, { reason: d.reason.slice(0, 1500), line: d.line });
    }
    for (const h of holds) await decideHold(db, h.id, 'rejected', by, `Rejected by the independent judges (${prov}).`);
    return { id: d.id, line: d.line, decision: d.decision, before, after: 'rejected', changed: [], note: d.reason.slice(0, 300) };
  }
  if (before === 'published') {
    for (const h of holds) await decideHold(db, h.id, 'published', by, `Published under owner decision 17 (${prov}); not yet reviewed by a person.`);
    return { id: d.id, line: d.line, decision: d.decision, before, after: before, changed: [], note: 'already in its final state' };
  }
  if (before !== 'candidate' && before !== 'in_review') throw new Error(`${d.id}: state ${before}`);
  const q = (field: string) => d.fixes.find((f) => f.field === field)?.quote;
  const fields: Record<string, unknown> = {};
  for (const f of d.fixes) {
    if (IA_FIELDS.has(f.field)) fields[f.field] = f.field === 'summary' ? String(f.value).replace(/^State:\s*(.)/, (_m, c: string) => c.toUpperCase()) : f.value;   // "State:" is a label left in the judges' text
    else if (f.field === 'method_note') { const v = String(f.value); fields.method_note = String(cur.method_note ?? '').includes(v) ? cur.method_note : [cur.method_note, `Independent judges, 8 Dec 2026: ${v}`].filter(Boolean).join('\n\n'); }
    else if (!(f.field in IA_DERIVED)) throw new Error(`${d.id}: no rule for a fix of ${f.field}`);
  }
  if (d.fixes.some((f) => f.field === 'sources' || f.field.startsWith('sources[') || f.field === 'document_url') && !IA_SOURCES[d.id]) throw new Error(`${d.id}: no source plan written`);
  const sources = IA_SOURCES[d.id] ? IA_SOURCES[d.id]!(cur.sources.map((s) => ({ ...s })), d, q) : undefined;
  const settle = `Hold settled by the independent judges (${prov}): published.`;
  if (!String(cur.editor_notes ?? '').includes(settle)) fields.editor_notes = [cur.editor_notes, settle].filter(Boolean).join('\n\n');
  const note = `Fixes of the independent judges applied (${prov}). ${d.fixes.map((f) => `${f.field}${f.quote ? ` [source: "${String(f.quote).slice(0, 160)}"]` : ''}`).join('; ')}`;
  const res = await applyCheckCorrections(db, def, d.id, { fields, ...(sources ? { sources } : {}) }, ACTOR, note.slice(0, 3900));
  // A record without a summary gets the fixed template over its corrected fields (as admin/held.ts does for a held record),
  // marked as such in its method note; no new facts.
  const r = (await loadRecord(db, def, d.id))!;
  if (!r.summary?.trim()) {
    const t = templateSummary(def, r);
    if (t) { await applyCheckCorrections(db, def, d.id, { fields: { summary: t, method_note: [r.method_note, `${TEMPLATE_MARK} (api/src/modules/observatory/template-summary.ts); applied 8 Dec 2026.`].filter(Boolean).join('\n') } }, ACTOR, `${TEMPLATE_MARK}.`); res.changed.push('summary'); }
  }
  try {
    // The required fields and checklist items the owner's decision of 24 Nov 2026 lets stay empty (shown as such publicly,
    // never filled in by us); every other blocking item still blocks.
    await publishByOwnerDecision(db, def, d.id, { approver: APPROVER, publisher: PUBLISHER, checkedOn: '2026-12-08',
      relaxRequired: DECISION_RELAXED_REQUIRED['impact-assessments'] ?? [], relaxItems: DECISION_RELAXED_ITEMS['impact-assessments'] ?? [],
      reference: `docs/prompts/OWNER-DECISIONS-2026-12-08.md, decision 17; ${REL} line ${d.line} (judges A and B, tie-breaker)`,
      note: `Published under owner decision 17 (no human review queue) after the decision of the independent judges: not yet reviewed by a person. ${prov}.` });
  } catch (e) {
    if (e instanceof ObservatoryError) throw new Error(`${d.id}: not published: ${e.code} ${JSON.stringify((e.extra as any)?.open ?? e.extra)}`);
    throw e;
  }
  for (const h of holds) await decideHold(db, h.id, 'published', by, `Published under owner decision 17 (${prov}); not yet reviewed by a person.`);
  await audit({ db }, STAFF, 'published a candidate of the Impact Assessments registry (independent judges, owner decision 17; not yet reviewed by a person)', d.id, { fields: res.changed, sources: !!sources, line: d.line, basis: d.basis });
  return { id: d.id, line: d.line, decision: d.decision, before, after: 'published', changed: [...res.changed, ...(sources ? ['sources'] : [])] };
}

export async function applyAlgorithmRegisterAdjudication(db: Db, o: { log?: (s: string) => void; only?: Set<string> } = {}) {
  const log = o.log ?? (() => {});
  const finals = readFinal();
  if (finals.length !== 90 || new Set(finals.map((x) => x.id)).size !== 90) throw new Error(`expected 90 unique decisions, found ${finals.length}`);
  for (const d of finals) if (d.redact_names?.length) throw new Error(`${d.id}: names to redact; no rule written`);
  const out: Outcome[] = [];
  for (const d of finals) {
    if (o.only && !o.only.has(d.id)) continue;
    const r = d.id.startsWith('AR-') ? await applyRegister(db, d) : d.id.startsWith('IA-') ? await applyImpact(db, d) : (() => { throw new Error(`${d.id}: unknown kind`); })();
    out.push(r);
    log(`${d.id}: ${d.decision} → ${r.after}${r.changed.length ? ` (${r.changed.join(', ')})` : ''}`);
  }
  const snap = await currentSnapshot(db);   // the register workbook is rebuilt on the next download (as admin/algorithms.ts hide/unhide)
  if (snap) await db.query(`DELETE FROM algo_files WHERE kind = 'workbook' AND snapshot = $1`, [snap.id]);
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const arg = (name: string) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
  const url = arg('--db') ?? process.env.DATABASE_URL;
  if (!url) { console.error('Give the database with --db or DATABASE_URL.'); process.exit(2); }
  const db = await openDb(url);
  try {
    const out = await applyAlgorithmRegisterAdjudication(db, { log: (s) => console.log(s), only: arg('--only') ? new Set(arg('--only')!.split(',')) : undefined });
    const after: Record<string, unknown> = {};
    const step = async (name: string, f: () => Promise<unknown>) => { try { after[name] = await f(); } catch (e) { after[name] = { error: (e as Error).message.slice(0, 300) }; } };
    await step('review_tasks', async () => { const { syncReview } = await import('../src/modules/review/sync.js'); await syncReview(db, 'adjudication-apply'); return { ok: true }; });
    await step('search', async () => { const { runSearchSync } = await import('../src/jobs/search-sync.js'); await runSearchSync(db, 'adjudication-apply'); return { ok: true }; });
    const ids = readFinal().map((x) => x.id);
    const one = async (sql: string, p: unknown[] = []) => (await db.query<any>(sql, p)).rows;
    const counts = {
      impact_assessments: await one(`SELECT state, count(*)::int AS n FROM obs_records WHERE dataset = 'impact-assessments' GROUP BY 1 ORDER BY 1`),
      algorithm_register_listed: (await one(`SELECT count(*)::int AS n FROM algo_systems WHERE hidden_at IS NULL AND withdrawn_at IS NULL`))[0].n,
      algorithm_register_held_for_owner: (await one(`SELECT count(*)::int AS n FROM algo_systems WHERE hidden_reason LIKE 'Held for the owner%'`))[0].n,
      holds_still_held: (await one(`SELECT count(*)::int AS n FROM pub_holds WHERE subject_id = ANY($1::text[]) AND state = 'held'`, [ids]))[0].n,
      open_review_tasks: await one(`SELECT queue, count(*)::int AS n FROM rev_tasks WHERE subject_id = ANY($1::text[]) AND state <> 'resolved' GROUP BY 1`, [ids]),
    };
    const report = { date: '2026-12-08', actor: ACTOR, publisher: PUBLISHER, input: REL, outcomes: out, after, counts,
      totals: { publish: out.filter((x) => x.decision === 'publish').length, reject: out.filter((x) => x.decision === 'reject').length } };
    console.log(JSON.stringify({ totals: report.totals, counts, after }, null, 1));
    if (arg('--report')) fs.writeFileSync(arg('--report')!, JSON.stringify(report, null, 1) + '\n');
  } finally { await db.close?.(); }
}
