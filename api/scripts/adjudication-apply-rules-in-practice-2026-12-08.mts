// Applies the final decisions of the independent judges on the 382 held or candidate Rules in Practice items (owner
// decision 17 of 8 Dec 2026, docs/prompts/OWNER-DECISIONS-2026-12-08.md: no human review queue; every held or candidate
// record gets a final publish/reject decision from independent judges).
//
//   npx tsx scripts/adjudication-apply-rules-in-practice-2026-12-08.mts --db <DATABASE_URL> [--dry] [--skip-post] [--report <file.json>]
//
// Input: data/research-2026-12/adjudication/rules-in-practice-final.jsonl (judges A and B plus the tie-breaker; 308 publish,
// 74 reject, no names to remove). Kinds of item and how each is written (the dataset's own functions, so ledgers, public
// corrections and the activity log are kept):
//   - sd_delivery:N (279, candidate delivery records of Duties on the state): the fixes through delivery.ts setDelivery
//     (sd_delivery:388), then decideDelivery 'approve' by the OWNER DECISION (basis owner_decision_batch, no staff account,
//     the reference names this file and line: migration 393). The 30 fixes "source_urls" (cite the consolidated text as
//     amended by Regulation (EU) 2026/1744) belong to the DUTY the row delivers: they are written once per duty as a
//     correction version (store.ts updateDuty + publishDutyVersion, with a public correction entry).
//   - sd:N:vM (2, candidate status changes of published delivery records): a new candidate version carrying the judges'
//     fixes (setDelivery), the older candidate rejected as replaced (rejectDeliveryVersions), the new one published
//     (publishDeliveryVersion, owner decision).
//   - SD-us-ca-sb53-003/-005 (candidate duties): updateDuty (the note), then decideDuties 'approve' (owner decision); their
//     delivery rows are approved after them.
//   - research lines RIP-* (42, lines of research files the importer could not take): reject = nothing in the database
//     (the line stays in its file, the reason is in this report). Publish:
//       * a related fact on an existing duty (7): the judges publish it "as a related fact on the existing duty only (no
//         status change, no new record)". The dataset has no public field for a related fact; the fact is recorded as a
//         dated lead on that duty's review note (internal) and in this report; no public value changes.
//       * a new duty of the Japanese AI Promotion Act (2): coded from the saved official text (quotes checked verbatim in
//         data/law-provisions/texts/jp-ja.txt) through store.ts importDuties into the matrix law jp-ai-promotion (the
//         judges' "jp-ai-promotion-act": Act No. 53 of 2025), published by the owner decision, with its delivery record.
//       * a new duty of an instrument that is NOT in the AI Law Provision Matrix (11: US EO 14365 and 14409, California
//         EO N-9-26, UK Data (Use and Access) Act 2025, Texas SB 1964): not applied. Duties are rows of a matrix law
//         (sd_duties.law_id → sd_law_scope → lpm_laws); adding a law to the matrix is a codebook release of its own. The
//         judges' publish decision and fixes are kept in this report as the input of that release.
//   - gov_observations:N (56): publish = correctObservation (the judges' source, title, publisher, evidence quote, note),
//     then confirmObservationByOwnerDecision; reject = decideObservation 'reject' (proposed) or, for an observation that
//     is already withdrawn (not public), the judges' reason added to its decision note. Holds (pub_holds) decided.
//   - ST-7D03DCCC (standards adoption): observatory applyCheckCorrections (status_as_of, effective_on), then
//     publishByOwnerDecision; hold decided 'published'.
//   - every decision: an activity-log line (admin_audit).
// Label: every publication names "Owner decision 17 ... not yet reviewed by a person" (approved_by_name / approver); the
// public label of basis owner_decision_batch says "not yet reviewed by a person". Nothing is deleted.
// Afterwards the unified review list (rev_tasks) and the search index are brought in step, so the admin review screens no
// longer list these items as waiting for the owner.
// Idempotent: an item already in its final state is left as it is.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../src/db.js';
import { openDb } from '../src/open-db.js';
import { audit } from '../src/admin/auth.js';
import '../src/modules/datasets/index.js';
import { decideDuties, importDuties, publishDutyVersion, updateDuty, type SdActor } from '../src/modules/datasets/state-duties/store.js';
import { decideDelivery, publishDeliveryVersion, rejectDeliveryVersions, setDelivery, type DeliveryInput } from '../src/modules/datasets/state-duties/delivery.js';
import { confirmObservationByOwnerDecision, correctObservation, decideObservation } from '../src/modules/datasets/governance-implementation/store.js';
import { observatory } from '../src/modules/observatory/registry.js';
import { applyCheckCorrections, loadRecord, publishByOwnerDecision } from '../src/modules/observatory/store.js';
import { decideHold } from '../src/modules/publishing/holds.js';
import { DECISION_RELAXED_ITEMS, DECISION_RELAXED_REQUIRED } from '../src/modules/observatory/template-summary.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REL = 'data/research-2026-12/adjudication/rules-in-practice-final.jsonl';
const FINAL = path.resolve(HERE, '..', REL);
const JP_TEXT = path.resolve(HERE, '../data/law-provisions/texts/jp-ja.txt');
export const ACTOR = 'import (adjudication 2026-12-08, owner decision 17: independent judges, not yet reviewed by a person)';
const STAFF = { id: null as unknown as string, name: ACTOR };
const DECIDER = 'Owner decision 17 of 8 Dec 2026 (independent judges; not yet reviewed by a person)';
const OWNER: SdActor = { kind: 'owner_decision', name: DECIDER };
const PUBLISHER = 'Adjudication 2026-12-08 publication';   // a bulk actor (ends in "publication"): never a person's review
const TODAY = '2026-12-08';
const CONSOLIDATED = 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02024R1689-20260727';
const AMENDING = 'https://eur-lex.europa.eu/eli/reg/2026/1744/oj';
const SOURCE_URLS_FIX = JSON.stringify(['https://eur-lex.europa.eu/eli/reg/2024/1689/oj', CONSOLIDATED, AMENDING]);

interface Fix { field: string; value: unknown; quote?: string; from: string }
interface Decision { id: string; decision: 'publish' | 'reject'; basis: string; reason: string; fixes: Fix[]; redact_names: string[]; line: number }
interface Outcome { id: string; line: number; decision: string; kind: string; before: string; after: string; applied: string[]; note?: string }
const readFinal = (): Decision[] => fs.readFileSync(FINAL, 'utf8').split('\n').map((l, i) => [l, i + 1] as const).filter(([l]) => l.trim()).map(([l, line]) => ({ ...JSON.parse(l), line }));
const refOf = (d: Decision) => `docs/prompts/OWNER-DECISIONS-2026-12-08.md decision 17; ${REL} line ${d.line} (${d.basis})`;
const fixOf = (d: Decision, field: string) => d.fixes.find((f) => f.field === field);
const iso = (v: unknown) => (v == null ? null : v instanceof Date ? v.toISOString() : String(v));
const day = (v: unknown) => (v == null ? null : iso(v)!.slice(0, 10));

/** Research lines the judges published as a related fact on an existing duty (no status change, no new record). */
const RELATED: Record<string, { duty: string; fact: string }> = {
  'RIP-2026-12-002': { duty: 'SD-eu-ai-act-039', fact: 'The Commission consulted on a draft addendum to the guidelines on prohibited practices (Article 96(1)(b)); a draft, not adopted guidelines.' },
  'RIP-2026-12-006': { duty: 'SD-eu-ai-act-027', fact: 'Commission news (20 Nov 2026): at its second meeting on 16 November 2026 the AI Act Advisory Forum adopted its Rules of Procedure.' },
  'RIP-2026-12-007': { duty: 'SD-eu-ai-act-028', fact: 'Commission news (25 Nov 2026): the AI Act Scientific Panel held its second regular meeting on 23 November 2026; its experts were appointed in June 2026.' },
  'RIP-2026-12-011': { duty: 'SD-eu-ai-act-039', fact: 'The Commission adopted guidelines on the transparency obligations of Article 50 (library entry published 20 July 2026; adoption date not stated).' },
  'RIP-2026-12-019': { duty: 'SD-us-ca-sb53-007', fact: 'Assembly Privacy and Consumer Protection Committee background paper (October 2026): the CalCompute provisions are contingent on funding, and the Legislature has not made an appropriation.' },
  'RIP-R2-004': { duty: 'SD-eu-ai-act-002', fact: 'Commission AI literacy page: examples of compliance are to be published from the repository of AI literacy practices (future tense); none published on the search date. The delivery row stays not assessed.' },
  'RIP-R2-005': { duty: 'SD-eu-ai-act-003', fact: 'Commission news (ninth AI Board meeting, 17 Sept 2026): the Board is working on the recommendations of Article 4(3); none adopted (tenth meeting page). The delivery row stays not assessed.' },
};
/** New duties of instruments that are not in the AI Law Provision Matrix: decided publish, not applicable here. */
const OUTSIDE_MATRIX = 'Not applied: the instrument is not a law of the AI Law Provision Matrix (lpm_laws), and a duty on the state is a row of a matrix law (sd_duties.law_id). Adding the instrument is a codebook release of its own (npm run state-duties:release); the judges\' publish decision and fixes are its input.';

/** The two Japanese duties (judges' fixes merged with the research line; quotes checked against the saved official text). */
const JP_LAW = 'jp-ai-promotion';
const JP_SOURCE = 'https://laws.e-gov.go.jp/law/507AC0000000053';
const JP: Record<string, { id: string; duty: Record<string, unknown>; unit: string; evidence: { url: string; title: string; quote: string; translation: string; date: string }; delivered_on: string; delivered_on_note?: string }> = {
  'RIP-2026-12-021': {
    id: 'SD-jp-ai-promotion-001',
    duty: { duty_type: 'plan_or_strategy', addressee_kind: 'single_body',
      quote_translation: 'The Government shall, in accordance with the basic principles and based on the basic measures set out in the preceding Chapter, establish a basic plan for the promotion of research, development and utilisation of AI-related technology (the "Artificial Intelligence Basic Plan").' },
    unit: '政府 (the Government)',
    evidence: { url: 'https://www8.cao.go.jp/cstp/ai/ai_plan/ai_plan.html', title: '人工知能基本計画 (Artificial Intelligence Basic Plan)', quote: '（過去の人工知能基本計画） 令和7年12月23日 閣議決定', translation: '(Previous Artificial Intelligence Basic Plan) Cabinet decision of 23 December 2025', date: '2025-12-23' },
    delivered_on: '2025-12-23' },
  'RIP-2026-12-022': {
    id: 'SD-jp-ai-promotion-002',
    duty: { duty_type: 'guidance', addressee_kind: 'single_body',
      quote_translation: 'The State shall take the necessary measures, including the development of guidelines consistent with the purport of international norms, in order to ensure the appropriate research, development and utilisation of AI-related technology.' },
    unit: '国 (the State)',
    evidence: { url: 'https://www8.cao.go.jp/cstp/ai/ai_guideline/ai_guideline.html', title: '人工知能関連技術の研究開発及び活用の適正性確保に関する指針 (Guidelines on ensuring the appropriateness of research, development and utilisation of AI-related technology)', quote: '人工知能関連技術の研究開発及び活用の適正性確保に関する指針 令和7年12月19日 本部決定', translation: 'Guidelines on ensuring the appropriateness of research and development and utilisation of AI-related technology; Headquarters decision of 19 December 2025', date: '2025-12-19' },
    delivered_on: '2025-12-19' },
};

async function holdsOf(db: Db, type: string, id: string) {
  return (await db.query<{ id: number; state: string }>(`SELECT id::int AS id, state FROM pub_holds WHERE subject_type = $1 AND subject_id = $2 ORDER BY id`, [type, id])).rows;
}

/** The fields of a delivery version as a DeliveryInput (for a replacing candidate version). */
function inputOfVersion(v: any, x: any): DeliveryInput {
  return { duty_id: x.duty_id, unit_code: x.unit_code, period: x.period, status: v.status, due_on: day(v.due_on), due_on_basis: v.due_on_basis,
    delivered_on: v.delivered_on ?? null, delivered_on_basis: v.delivered_on_not_established ? 'not_established' : v.delivered_on_basis, delivered_on_note: v.delivered_on_note ?? null, part_note: v.part_note ?? null,
    evidence: v.evidence_url ? { evidence_url: v.evidence_url, evidence_title: v.evidence_title, evidence_publisher: v.evidence_publisher, evidence_kind: v.evidence_kind, evidence_quote: v.evidence_quote,
      evidence_language: v.evidence_language, evidence_translation: v.evidence_translation, evidence_date: v.evidence_date, evidence_date_basis: v.evidence_date_basis, evidence_retrieved_at: iso(v.evidence_retrieved_at)!, evidence_sha256: v.evidence_sha256 } : null,
    as_of: day(v.as_of), origin: 'ai_research' };
}

export async function applyRulesInPracticeAdjudication(db: Db, o: { dry?: boolean; log?: (s: string) => void } = {}) {
  const log = o.log ?? (() => {});
  const dry = !!o.dry;
  const finals = readFinal();
  if (finals.length !== 382 || new Set(finals.map((x) => x.id)).size !== 382) throw new Error(`expected 382 unique decisions, found ${finals.length}`);
  if (finals.some((d) => d.redact_names?.length)) throw new Error('a name to remove: not expected in this file (both judges listed none)');
  const out: Outcome[] = [];
  const by = { name: ACTOR, staffId: null };
  const jpText = fs.readFileSync(JP_TEXT, 'utf8');

  // ---- 1. duty corrections asked through the delivery rows (source_urls), once per duty
  const sourceFixDuties = new Set<string>();
  for (const d of finals) {
    const f = fixOf(d, 'source_urls');
    if (!f) continue;
    if (JSON.stringify(f.value) !== SOURCE_URLS_FIX) throw new Error(`${d.id}: unexpected source_urls value`);
    const x = (await db.query<any>(`SELECT duty_id FROM sd_delivery WHERE id = $1::bigint`, [d.id.split(':')[1]])).rows[0];
    sourceFixDuties.add(x.duty_id);
  }
  const dutyFix: Record<string, string> = {};
  for (const dutyId of [...sourceFixDuties].sort()) {
    const du = (await db.query<any>(`SELECT * FROM sd_duties WHERE id = $1`, [dutyId])).rows[0];
    const sentence = `Quoted from the consolidated text of 27 July 2026 (Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744, ${AMENDING}).`;
    if (du.source_url === CONSOLIDATED && String(du.note ?? '').includes(sentence)) { dutyFix[dutyId] = 'already'; continue; }
    if (du.text_version_id !== 'eu-ai-act@2026-07-27-consolidated') throw new Error(`${dutyId}: not on the consolidated text version`);
    if (!dry) {
      const reason = `Owner decision 17 (independent judges, ${REL}): the quoted words and dates are those of the consolidated text of 27.07.2026 (CELEX 02024R1689-20260727), not of the original Official Journal text; the duty now cites that text and the amending Regulation (EU) 2026/1744.`;
      const r = await updateDuty(db, dutyId, { source_url: CONSOLIDATED, note: [du.note, sentence].filter(Boolean).join(' ') }, OWNER, { kind: 'correction', reason });
      const p = await publishDutyVersion(db, [r.version_id!], OWNER, { approvalRef: `docs/prompts/OWNER-DECISIONS-2026-12-08.md decision 17; ${REL} (fix "source_urls" of judge B on the delivery rows of ${dutyId})`,
        correction: { summary: `The duty now cites the consolidated text of the AI Act of 27 July 2026 (as amended by Regulation (EU) 2026/1744), from which its words are quoted; before, it cited the original Official Journal text. Decided by independent judges (owner decision 17); not yet reviewed by a person.` } });
      if (p.refused.length) throw new Error(`${dutyId}: correction not published: ${p.refused[0]!.reason}`);
      await audit({ db }, STAFF, 'published a correction of a duty on the state (cites the consolidated text; independent judges, owner decision 17; not yet reviewed by a person)', dutyId, { version: r.version_id });
    }
    dutyFix[dutyId] = 'corrected';
    log(`${dutyId}: source corrected (consolidated text)`);
  }

  // ---- 2. candidate duties (SB 53) before their delivery rows
  for (const d of finals.filter((x) => x.id.startsWith('SD-'))) {
    const du = (await db.query<any>(`SELECT * FROM sd_duties WHERE id = $1`, [d.id])).rows[0];
    if (!du) throw new Error(`${d.id}: no such duty`);
    const applied: string[] = [];
    if (du.state === 'candidate' && !dry) {
      const note = fixOf(d, 'note');
      if (note && du.note !== note.value) { await updateDuty(db, d.id, { note: String(note.value), recheck: false, recheck_reason: null }, OWNER); applied.push('note'); }
      const r = await decideDuties(db, [d.id], 'approve', OWNER, undefined, { approvalRef: refOf(d), reviewNotes: { [d.id]: `Published under owner decision 17 (independent judges; not yet reviewed by a person). ${d.reason.slice(0, 600)}` } });
      if (r.refused.length) throw new Error(`${d.id}: not approved: ${r.refused[0]!.reason}`);
      await audit({ db }, STAFF, 'published a duty on the state (independent judges, owner decision 17; not yet reviewed by a person)', d.id, { line: d.line, basis: d.basis, fields: applied });
    }
    out.push({ id: d.id, line: d.line, decision: d.decision, kind: 'sd_duty', before: du.state, after: dry ? du.state : 'published', applied });
    log(`${d.id}: ${du.state} -> published`);
  }

  // ---- 3. Japanese duties from research lines (new rows of the matrix law jp-ai-promotion)
  const jpDecisions = finals.filter((d) => JP[d.id]);
  if (jpDecisions.some((d) => d.decision !== 'publish')) throw new Error('a Japanese duty is not a publish');
  const jpRows = jpDecisions.map((d) => {
    const j = JP[d.id]!;
    const quote = String(fixOf(d, 'law_quote')!.value);
    if (!jpText.includes(quote)) throw new Error(`${d.id}: the law quote is not in the saved official text`);
    const what = fixOf(d, 'what')?.value ?? (d.id === 'RIP-2026-12-022' ? 'Set the guidelines on ensuring the appropriateness of research, development and use of AI-related technology.' : null);
    const scopeNote = d.id === 'RIP-2026-12-022' ? 'Coded for the guidelines Article 13 names; the article\'s other necessary measures are not assessed.' : null;
    return { id: j.id, law_id: JP_LAW, duty_type: j.duty.duty_type as any, addressee_as_written: String(fixOf(d, 'addressee')!.value), addressee_kind: 'single_body' as const,
      what: String(what), articles: String(fixOf(d, 'articles')!.value), quote, quote_language: 'ja', quote_translation: String(j.duty.quote_translation), source_url: JP_SOURCE,
      deadline_kind: 'none_stated' as const, note: scopeNote, units: [{ unit_code: 'self', unit_name: j.unit, jurisdiction: 'Japan' }],
      coded_on: TODAY, coder: 'Independent judges A and B with tie-breaker (Fable), owner decision 17; from the saved official text', retrieved_at: '2026-12-01T00:00:00.000Z',
      text_file_sha256: '76cd61bc145cb45b3246a4c8918c459a977b5139c7570cd6a22d0fb24eba8d4f', quote_check: 'pass' as const, created_by_kind: 'ai_model' as const };
  });
  if (!dry) {
    const rep = await importDuties(db, { release: 'adjudication-2026-12-08-rules-in-practice', codebook_version: 1, coded_on: TODAY, coder: 'Independent judges (owner decision 17)', laws: [{ law_id: JP_LAW }], duties: jpRows as any }, { kind: 'system', name: ACTOR });
    if (rep.problems.length || rep.differs?.length) throw new Error(`Japanese duties: ${JSON.stringify(rep.problems)} ${JSON.stringify(rep.differs)}`);
  }
  for (const d of jpDecisions) {
    const j = JP[d.id]!;
    const du = (await db.query<any>(`SELECT state FROM sd_duties WHERE id = $1`, [j.id])).rows[0];
    if (!dry && du?.state === 'candidate') {
      const r = await decideDuties(db, [j.id], 'approve', OWNER, undefined, { approvalRef: refOf(d) });
      if (r.refused.length) throw new Error(`${j.id}: not approved: ${r.refused[0]!.reason}`);
    }
    const partNote = fixOf(d, 'part_note');
    if (!dry) {
      const cur = (await db.query<any>(`SELECT id, state FROM sd_delivery WHERE duty_id = $1 AND unit_code = 'self' AND period = 'once'`, [j.id])).rows[0];
      if (!cur || cur.state === 'candidate') {
        const s = await setDelivery(db, { duty_id: j.id, unit_code: 'self', status: 'done', delivered_on: j.delivered_on, delivered_on_basis: 'stated_in_document',
          delivered_on_note: d.id === 'RIP-2026-12-021' ? String(partNote!.value) : null,
          evidence: { evidence_url: j.evidence.url, evidence_title: j.evidence.title, evidence_publisher: 'Cabinet Office, Government of Japan', evidence_kind: 'government_site', evidence_quote: j.evidence.quote,
            evidence_language: 'ja', evidence_translation: j.evidence.translation, evidence_date: j.evidence.date, evidence_retrieved_at: '2026-12-08T00:00:00.000Z' },
          as_of: TODAY, origin: 'ai_research', note: `Research line ${d.id} (owner decision 17).` }, OWNER);
        const a = await decideDelivery(db, [s.delivery_id], 'approve', OWNER, undefined, { approvalRef: refOf(d) });
        if (a.refused.length) throw new Error(`${j.id}: delivery not approved: ${a.refused[0]!.reason}`);
      }
      await audit({ db }, STAFF, 'published a duty on the state and its delivery record from a research line (independent judges, owner decision 17; not yet reviewed by a person)', j.id, { line: d.line, research_line: d.id });
    }
    out.push({ id: d.id, line: d.line, decision: d.decision, kind: 'research_line (new duty, matrix law)', before: 'research line', after: dry ? 'planned' : `published as ${j.id}`, applied: d.fixes.map((f) => f.field) });
    log(`${d.id}: published as ${j.id}`);
  }

  // ---- 4. delivery rows
  for (const d of finals.filter((x) => x.id.startsWith('sd_delivery:'))) {
    const id = d.id.split(':')[1]!;
    const x = (await db.query<any>(`SELECT x.*, u.unit_name FROM sd_delivery x JOIN sd_units u ON u.duty_id = x.duty_id AND u.unit_code = x.unit_code WHERE x.id = $1::bigint`, [id])).rows[0];
    if (!x) throw new Error(`${d.id}: no such delivery record`);
    if (d.decision !== 'publish') throw new Error(`${d.id}: only publish decisions expected for delivery rows`);
    const applied: string[] = [];
    if (fixOf(d, 'source_urls')) applied.push(`source_urls: on duty ${x.duty_id} (${dutyFix[x.duty_id]})`);
    if (x.state === 'candidate' && !dry) {
      if (d.id === 'sd_delivery:388') {
        const v = (k: string) => String(fixOf(d, k)!.value);
        await setDelivery(db, { duty_id: x.duty_id, unit_code: x.unit_code, period: x.period, status: 'done', delivered_on: v('delivered_on'), delivered_on_basis: 'stated_in_document',
          delivered_on_note: `${v('part_note')} The decree's own addenda give the number and date: Presidential Decree No. 36053 of 21 January 2026, in force from 22 January 2026; the Ministry of Science and ICT page corroborates it.`,
          evidence: { evidence_url: v('evidence_url'), evidence_title: v('evidence_title'), evidence_publisher: v('evidence_publisher'), evidence_kind: 'government_site',
            evidence_quote: '부      칙 <대통령령 제36053호, 2026. 1. 21.> 제1조(시행일) 이 영은 2026년 1월 22일부터 시행한다.', evidence_language: 'ko',
            evidence_translation: 'Addenda <Presidential Decree No. 36053, 21 Jan 2026> Article 1 (Enforcement date) This Decree shall enter into force on 22 January 2026.', evidence_retrieved_at: '2026-12-01T00:00:00.000Z' },
          as_of: TODAY, origin: 'ai_research', note: `Fixes of the independent judges (owner decision 17): ${REL} line ${d.line}.` }, OWNER);
        await db.query(`UPDATE sd_units SET unit_name = $3 WHERE duty_id = $1 AND unit_code = $2`, [x.duty_id, x.unit_code, v('unit_name')]);
        applied.push('status', 'delivered_on', 'evidence_*', 'delivered_on_note (part_note)', 'unit_name');
      }
      const r = await decideDelivery(db, [id], 'approve', OWNER, undefined, { approvalRef: refOf(d) });
      if (r.refused.length) throw new Error(`${d.id}: not approved: ${r.refused[0]!.reason}`);
      await audit({ db }, STAFF, 'published a delivery record of a duty on the state (independent judges, owner decision 17; not yet reviewed by a person)', d.id, { line: d.line, basis: d.basis, applied });
    }
    out.push({ id: d.id, line: d.line, decision: d.decision, kind: 'sd_delivery', before: x.state, after: dry ? x.state : 'published', applied });
  }
  log(`delivery rows: ${out.filter((x) => x.kind === 'sd_delivery').length}`);

  // ---- 5. status changes of published delivery records (candidate versions)
  for (const d of finals.filter((x) => /^sd:\d+:v\d+$/.test(x.id))) {
    const [, did, v] = d.id.split(':');
    const vid = v!.slice(1);
    const x = (await db.query<any>(`SELECT * FROM sd_delivery WHERE id = $1::bigint`, [did])).rows[0];
    const cands = (await db.query<any>(`SELECT * FROM sd_delivery_versions WHERE delivery_id = $1::bigint AND state = 'candidate' ORDER BY id`, [did])).rows;
    const before = (await db.query<any>(`SELECT state FROM sd_delivery_versions WHERE id = $1::bigint`, [vid])).rows[0]?.state;
    const applied: string[] = [];
    const status = String(fixOf(d, 'status')?.value ?? (await db.query<any>(`SELECT status FROM sd_delivery_versions WHERE id = $1::bigint`, [vid])).rows[0].status);
    if (x.status === status && !cands.length) { out.push({ id: d.id, line: d.line, decision: d.decision, kind: 'sd_delivery_version', before: String(before), after: 'already published', applied }); continue; }
    // the base: the newest candidate (sd:22 — v124 was already replaced by v125 "done" under the same decision)
    const base = cands.at(-1);
    if (!base) throw new Error(`${d.id}: no candidate version`);
    const input = inputOfVersion(base, x);
    input.status = status as any;
    const pn = fixOf(d, 'part_note');
    if (pn) { if (status === 'partly') input.part_note = String(pn.value); else input.delivered_on_note = String(pn.value); applied.push(status === 'partly' ? 'part_note' : 'delivered_on_note (part_note of the judges; a done status keeps no part note)'); }
    if (fixOf(d, 'status')) applied.push('status');
    if (!dry) {
      const s = await setDelivery(db, input, OWNER, { kind: 'status_change', reason: `Owner decision 17 (independent judges, ${REL} line ${d.line}): ${d.reason.slice(0, 900)}` });
      const rej = await rejectDeliveryVersions(db, cands.map((c) => String(c.id)), OWNER, `Replaced by version ${s.version_id}, which carries the fixes of the independent judges (owner decision 17, ${REL} line ${d.line})`);
      if (rej.refused.length) throw new Error(`${d.id}: ${JSON.stringify(rej.refused)}`);
      const p = await publishDeliveryVersion(db, [s.version_id!], OWNER, { approvalRef: refOf(d) });
      if (p.refused.length) throw new Error(`${d.id}: not published: ${p.refused[0]!.reason}`);
      await audit({ db }, STAFF, 'published a status change of a delivery record (independent judges, owner decision 17; not yet reviewed by a person)', d.id, { line: d.line, version: s.version_id, replaced: cands.map((c) => c.id), applied });
    }
    out.push({ id: d.id, line: d.line, decision: d.decision, kind: 'sd_delivery_version', before: String(before), after: dry ? 'planned' : `published (${status})`, applied });
    log(`${d.id}: ${status}`);
  }

  // ---- 6. research lines: related facts, outside-matrix duties, rejects
  for (const d of finals.filter((x) => x.id.startsWith('RIP-') && !JP[x.id])) {
    if (d.decision === 'reject') { out.push({ id: d.id, line: d.line, decision: 'reject', kind: 'research_line', before: 'research line (not in the database)', after: 'rejected (kept in its research file; no database record)', applied: [], note: d.reason.slice(0, 400) }); continue; }
    const rel = RELATED[d.id];
    if (rel) {
      const lead = `[${TODAY}] Related fact (research line ${d.id}, published by the independent judges under owner decision 17 as a related fact only; no status change): ${rel.fact}`;
      const du = (await db.query<any>(`SELECT review_note FROM sd_duties WHERE id = $1`, [rel.duty])).rows[0];
      if (!du) throw new Error(`${d.id}: duty ${rel.duty} not found`);
      if (!dry && !String(du.review_note ?? '').includes(`research line ${d.id}`)) {
        await db.query(`UPDATE sd_duties SET review_note = concat_ws(E'\n', review_note, $2::text) WHERE id = $1`, [rel.duty, lead]);
        await audit({ db }, STAFF, 'recorded a related fact on a duty on the state (independent judges, owner decision 17; no status change)', rel.duty, { line: d.line, research_line: d.id });
      }
      out.push({ id: d.id, line: d.line, decision: 'publish', kind: 'research_line (related fact)', before: 'research line', after: `related fact recorded on ${rel.duty} (no public field; no status change)`, applied: [] });
      continue;
    }
    out.push({ id: d.id, line: d.line, decision: 'publish', kind: 'research_line (new duty, instrument outside the matrix)', before: 'research line', after: 'not applied', applied: [], note: `${OUTSIDE_MATRIX} Fixes: ${JSON.stringify(d.fixes)}`.slice(0, 2000) });
  }

  // ---- 7. governance observations
  for (const d of finals.filter((x) => x.id.startsWith('gov_observations:'))) {
    const id = Number(d.id.split(':')[1]);
    const ob = (await db.query<any>(`SELECT * FROM gov_observations WHERE id = $1`, [id])).rows[0];
    if (!ob) throw new Error(`${d.id}: not found`);
    const holds = await holdsOf(db, 'gov_observations', String(id));
    const applied: string[] = [];
    let after = ob.review_state;
    if (d.decision === 'reject') {
      if (!dry) {
        const why = `Rejected by the independent judges (owner decision 17 of 8 Dec 2026; ${REL} line ${d.line}; kept, not published): ${d.reason}`.slice(0, 1000);
        if (ob.review_state === 'proposed') { await decideObservation(db, id, { decision: 'reject', note: why }, { name: ACTOR, staffId: null as unknown as string, role: 'owner decision' }); after = 'rejected'; }
        else if (ob.review_state === 'withdrawn' && !String(ob.decision_note ?? '').includes('owner decision 17')) await db.query(`UPDATE gov_observations SET decision_note = left(concat_ws(' ', decision_note, $2::text), 2000) WHERE id = $1`, [id, why]);
        else if (ob.review_state === 'confirmed') throw new Error(`${d.id}: confirmed; a reject would need a withdrawal`);
        for (const h of holds) if (h.state === 'held') await decideHold(db, h.id, 'rejected', by, `Rejected by the independent judges (${REL} line ${d.line}).`);
        await audit({ db }, STAFF, 'rejected a governance observation (independent judges, owner decision 17; not published, kept)', d.id, { line: d.line, basis: d.basis, state: after });
      }
    } else {
      const patch: Record<string, unknown> = {};
      for (const k of ['source_url', 'source_title', 'source_publisher', 'coding_note'] as const) { const f = fixOf(d, k); if (f) patch[k] = f.value; }
      const srcQuote = fixOf(d, 'source_url')?.quote;
      if (srcQuote && !ob.evidence_quote) patch.evidence_quote = srcQuote;
      patch.as_of = TODAY;
      for (const f of d.fixes) if (!(f.field in patch)) throw new Error(`${d.id}: fix ${f.field} has no field`);
      applied.push(...Object.keys(patch));
      if (!dry && ob.review_state === 'proposed') {
        await correctObservation(db, id, patch, ACTOR, `Fixes of the independent judges (owner decision 17; ${REL} line ${d.line}).`);
        await confirmObservationByOwnerDecision(db, id, { name: DECIDER, reference: refOf(d), note: `Confirmed under owner decision 17 after the decision of the independent judges: not yet reviewed by a person.` });
        after = 'confirmed';
      }
      if (!dry) {
        for (const h of holds) if (h.state === 'held') await decideHold(db, h.id, 'published', by, `Published under owner decision 17 (${REL} line ${d.line}); not yet reviewed by a person.`);
        await audit({ db }, STAFF, 'confirmed (published) a governance observation (independent judges, owner decision 17; not yet reviewed by a person)', d.id, { line: d.line, basis: d.basis, fields: applied });
      }
    }
    out.push({ id: d.id, line: d.line, decision: d.decision, kind: 'gov_observation', before: ob.review_state, after: dry ? ob.review_state : after, applied });
  }
  log(`governance observations: ${out.filter((x) => x.kind === 'gov_observation').length}`);

  // ---- 8. standards adoption
  for (const d of finals.filter((x) => x.id.startsWith('ST-'))) {
    const def = observatory('standards-implementation')!;
    const cur = await loadRecord(db, def, d.id) as any;
    if (!cur) throw new Error(`${d.id}: not found`);
    const holds = await holdsOf(db, 'obs_records', d.id);
    const fields: Record<string, unknown> = {};
    const applied: string[] = [];
    fields.status_as_of = String(fixOf(d, 'status_as_of')!.value);
    const pub = String(fixOf(d, 'official_publication_date')!.value);
    if (!cur.effective_on) { fields.effective_on = pub; fields.effective_source = 'https://eur-lex.europa.eu/eli/dec_impl/2026/2274/oj'; applied.push('effective_on (official_publication_date: OJ L 2026/2274 of 14.10.2026)'); }
    else applied.push(`official_publication_date: the record's date (as stated) is ${cur.effective_on}; kept`);
    applied.push('status_as_of');
    const before = cur.state;
    if (!dry && before !== 'published') {
      fields.editor_notes = [cur.editor_notes, `Decided by the independent judges (owner decision 17; ${REL} line ${d.line}): published; not yet reviewed by a person. The Official Journal act was re-read in the official Spanish edition (boe.es) because EUR-Lex answers programs with a bot check.`].filter(Boolean).join('\n\n');
      await applyCheckCorrections(db, def, d.id, { fields }, ACTOR, `Fixes of the independent judges applied (${refOf(d)}).`);
      await publishByOwnerDecision(db, def, d.id, { approver: 'Owner decision 17 of 8 December 2026 (no human review queue: final decision of independent judges)', publisher: PUBLISHER, checkedOn: TODAY,
        relaxRequired: DECISION_RELAXED_REQUIRED[def.dataset] ?? [], relaxItems: DECISION_RELAXED_ITEMS[def.dataset] ?? [], reference: refOf(d),
        note: 'Published under owner decision 17 (no human review queue) after the decision of the independent judges: not yet reviewed by a person.' } as any);
      for (const h of holds) if (h.state === 'held') await decideHold(db, h.id, 'published', by, `Published under owner decision 17 (${REL} line ${d.line}); not yet reviewed by a person.`);
      await audit({ db }, STAFF, 'published a Standards Implementation record (independent judges, owner decision 17; not yet reviewed by a person)', d.id, { line: d.line, fields: applied });
    }
    out.push({ id: d.id, line: d.line, decision: d.decision, kind: 'std_adoption', before, after: dry ? before : 'published', applied });
  }

  if (out.length !== 382) throw new Error(`outcomes ${out.length}, expected 382`);
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const arg = (name: string) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
  const url = arg('--db') ?? process.env.DATABASE_URL;
  if (!url) { console.error('Give the database with --db or DATABASE_URL.'); process.exit(2); }
  const dry = process.argv.includes('--dry');
  const db = await openDb(url);
  try {
    if (!dry) { const { migrate } = await import('../src/migrate.js'); const applied = await migrate(db); if (applied.length) console.log(`migrations applied: ${applied.join(', ')}`); }
    const q = async (sql: string) => (await db.query<any>(sql)).rows;
    const counts = async () => ({
      sd_duties: await q(`SELECT state, count(*)::int AS n FROM sd_duties GROUP BY 1 ORDER BY 1`),
      sd_delivery: await q(`SELECT state, count(*)::int AS n FROM sd_delivery GROUP BY 1 ORDER BY 1`),
      sd_delivery_versions: await q(`SELECT state, count(*)::int AS n FROM sd_delivery_versions GROUP BY 1 ORDER BY 1`),
      gov_observations: await q(`SELECT review_state AS state, count(*)::int AS n FROM gov_observations GROUP BY 1 ORDER BY 1`),
      std_adoptions: await q(`SELECT state, count(*)::int AS n FROM obs_records WHERE dataset = 'standards-implementation' GROUP BY 1 ORDER BY 1`),
    });
    const before = await counts();
    const out = await applyRulesInPracticeAdjudication(db, { dry, log: (s) => console.log(s) });
    const post: Record<string, unknown> = {};
    if (!dry && !process.argv.includes('--skip-post')) {
      const step = async (name: string, f: () => Promise<unknown>) => { try { post[name] = await f(); } catch (e) { post[name] = { error: (e as Error).message.slice(0, 300) }; } };
      await step('review_tasks', async () => { const { syncReview } = await import('../src/modules/review/sync.js'); await syncReview(db, 'adjudication-apply'); return { ok: true }; });
      await step('search', async () => { const { runSearchSync } = await import('../src/jobs/search-sync.js'); await runSearchSync(db, 'adjudication-apply'); return { ok: true }; });
    }
    const after = await counts();
    const open_review = {
      pub_holds_held: await q(`SELECT subject_type, count(*)::int AS n FROM pub_holds WHERE state = 'held' AND (subject_type = 'gov_observations' OR subject_id = 'ST-7D03DCCC') GROUP BY 1`),
      rev_tasks_open: await q(`SELECT queue, count(*)::int AS n FROM rev_tasks WHERE state <> 'resolved' AND (subject_type = 'gov_observations' OR subject_id = 'ST-7D03DCCC') GROUP BY 1`).catch(() => null),
      sd_candidates: await q(`SELECT 'sd_duties' AS t, count(*)::int AS n FROM sd_duties WHERE state = 'candidate' UNION ALL SELECT 'sd_delivery', count(*)::int FROM sd_delivery WHERE state = 'candidate' UNION ALL SELECT 'sd_delivery_versions', count(*)::int FROM sd_delivery_versions WHERE state = 'candidate'`),
    };
    const tally = (pred: (x: Outcome) => boolean) => out.filter(pred).length;
    const summary = {
      publish: tally((x) => x.decision === 'publish'), reject: tally((x) => x.decision === 'reject'),
      publish_applied: tally((x) => x.decision === 'publish' && !/not applied/.test(x.after) && !/related fact/.test(x.after)),
      publish_related_fact_recorded: tally((x) => /related fact/.test(x.after)),
      publish_not_applied_outside_matrix: tally((x) => /not applied/.test(x.after)),
      reject_in_database: tally((x) => x.decision === 'reject' && x.kind !== 'research_line'),
      reject_research_lines_no_record: tally((x) => x.decision === 'reject' && x.kind === 'research_line'),
    };
    const report = { date: TODAY, dry, actor: ACTOR, decider: DECIDER, input: REL, summary, before, after, open_review, post, outcomes: out };
    console.log(JSON.stringify({ summary, before, after, open_review, post }, null, 1));
    if (arg('--report')) fs.writeFileSync(arg('--report')!, JSON.stringify(report, null, 1) + '\n');
  } finally { await db.close?.(); }
}
