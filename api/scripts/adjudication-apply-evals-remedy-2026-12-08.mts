// Applies the final decisions of the independent judges on the 29 held or candidate records of the Evaluation & Audit
// observatory (5, evo_evaluations) and the Accountability & Remedy observatory (24, acc_mechanisms) — owner decision 17 of
// 8 Dec 2026: no human review queue; every held or candidate record gets a final publish/reject decision from independent
// judges.
//
//   npx tsx scripts/adjudication-apply-evals-remedy-2026-12-08.mts --db <DATABASE_URL> [--dry] [--report <file.json>]
//
// Input: data/research-2026-12/adjudication/evals-remedy-final.jsonl (one decision per record; judges A and B plus the
// tie-breaker; 25 publish, 4 reject; 179 merged fixes). Several of the 25 had already been published earlier on 8 Dec by
// the Phase 3 import (decision P) or by an earlier decision-17 pass; the judges' fixes are applied to them as corrections of
// a published record (a public change-log line), the others are published here.
//
// Every fix gets a recorded disposition (report: `fixes`): applied (the value written, by the plan below), already in the
// record (the value the record holds is the judges' value or says the same), noted (kept in the editor notes, e.g. a
// proposed link, which would otherwise wait for a person), or not applied with the reason. A fix with no disposition
// stops the run.
//
// How it writes (the observatory's own functions, so trails, record versions, claims and the activity log are kept):
//   - publish, not yet published: observatory/store.ts applyCheckCorrections (the fixes: a trail line and a record
//     version whose note carries the provenance), then publishByOwnerDecision by a bulk actor ending in "publication"
//     (approval basis owner_decision: labelled "not yet reviewed by a person"), then the holds (pub_holds) are decided
//     'published'.
//   - publish, already published: applyCheckCorrections with allowPublished (public change-log line "updated"); the record
//     stays published under its owner decision (not reviewed by a person); its holds are decided 'published'.
//   - reject: rejectByDecision (state rejected with the reason; never deleted); holds decided 'rejected'.
//   - every decision: an activity-log line (admin_audit).
// Names of private individuals: AM-3FC049AE's lead applicant appears in the court's case title only; the record must not
// carry the name (checked after the write, in every field, source and claim of every record of the file).
// Afterwards the unified review list (rev_tasks) and the search index are brought in step, so the admin review screens no
// longer list these records as waiting for the owner.
// Idempotent: a record already in its final state with the values written is left as it is.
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
import { DECISION_RELAXED_ITEMS, DECISION_RELAXED_REQUIRED } from '../src/modules/observatory/template-summary.js';
import { decidePair } from '../src/modules/dedup/decide.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REL = 'data/research-2026-12/adjudication/evals-remedy-final.jsonl';
const FINAL = path.resolve(HERE, '..', REL);
export const ACTOR = 'import (adjudication 2026-12-08, owner decision 17: independent judges, not yet reviewed by a person)';
const PUBLISHER = 'Adjudication 2026-12-08 publication';   // a bulk actor (ends in "publication"): never a person's review
const STAFF = { id: null as unknown as string, name: ACTOR };
const APPROVER = 'Owner decision 17 of 8 December 2026 (no human review queue: final decision of independent judges)';
const TODAY = '2026-12-08';
/** Names of private individuals that must never be published (redact_names of the file, the name part). */
const PRIVATE_NAMES = (): string[] => [...new Set(readFinal().flatMap((d) => d.redact_names ?? []).map((n) => n.split(' (')[0]!.trim()).filter(Boolean))];   // read from the file, not repeated in code

interface Fix { field: string; value: unknown; quote?: string; from: string }
interface Decision { id: string; group: string; decision: 'publish' | 'reject'; basis: string; reason: string; fixes: Fix[]; redact_names: string[]; line: number }
const readFinal = (): Decision[] => fs.readFileSync(FINAL, 'utf8').split('\n').map((l, i) => [l, i + 1] as const).filter(([l]) => l.trim()).map(([l, line]) => ({ ...JSON.parse(l), line }));
const provenanceOf = (d: Decision) => `owner decision 17 of 8 Dec 2026; ${REL} line ${d.line}; ${d.basis}`;

type SrcEdit = { match: string; set?: Partial<ObsSource> } | { add: Partial<ObsSource> & { url: string } };
interface Plan {
  /** field values written (the judges' value, or their instruction turned into a value) */
  set?: Record<string, unknown>;
  /** [field, old, new]: a text replacement in the record's current text (old found exactly once, or new already there) */
  replace?: [string, string, string][];
  /** sentences appended to the summary (skipped when already there) */
  append?: string[];
  /** source edits */
  sources?: SrcEdit[];
  /** dispositions of fixes that are not a plain field write: fix field → text (prefix "noted:", "already:", "not applied:", "applied:") */
  handled?: Record<string, string>;
  /** a sentence kept in the editor notes (links proposed by the judges, remarks without a field) */
  notes?: string[];
}
const LINK_NOTE = (ids: string) => `Related records named by the judges (not linked automatically: a proposed link waits for a person, and decision 17 keeps no review queue): ${ids}.`;
const RELATED = (ids: string) => ({ related_cases: `noted: ${LINK_NOTE(ids)}` });
const OUTCOME_SAME = 'already: the outcome fields (outcome_type, outcome_date, outcome_status, amount, currency, people covered) were filled from the same sources by the Phase 3 import on 8 Dec 2026 (owner decision 6, migration 391) and say the same; A\'s separate values are kept as the record holds them';
const outcomeSame = { outcome_kind: OUTCOME_SAME, outcome_date: OUTCOME_SAME, outcome_status: OUTCOME_SAME, outcome_amount: OUTCOME_SAME, outcome_currency: OUTCOME_SAME, people_covered: OUTCOME_SAME };

const AISI = 'https://www.aisi.gov.uk/blog/incident-report-unsanctioned-agent-behaviour-during-cyber-testing'; void AISI;
const CBSA_PDF = 'https://open.canada.ca/data/dataset/b8a34d1b-d27f-4506-973c-d2ea2f68c623/resource/1456b0c8-b753-4457-ab2a-2326c605f9da/download/cbsa-traveller-compliance-indicator-tci-plain-language-summary-of-peer-review-and-responses.pdf';
const OMB = 'https://www.ombudsman.europa.eu/en/make-a-complaint';
const BFDI = 'https://www.bfdi.bund.de/DE/Buerger/Inhalte/Allgemein/Datenschutz/BeschwerdeBeiDatenschutzbehoereden.html';
const ROBO_ORDER = 'https://gordonlegal.com.au/wp-content/uploads/2026/06/Court-Order-Justice-Beach-23-June-2026_VID1252-2019.pdf';
const ROBO_FCA = 'https://www.judgments.fedcourt.gov.au/judgments/Judgments/fca/single/2026/2026fca1029';
const ROBO_JUDG = 'https://gordonlegal.com.au/wp-content/uploads/2026/10/2026FCA1029-Federal-Court-Judgement.pdf';
const FTC_DNP_ORDER = 'https://www.ftc.gov/system/files/ftc_gov/pdf/2323042_donotpay_decision_and_order_0.pdf';

const PLANS: Record<string, Plan> = {
  'EV-1F7702E9': { handled: {
    'sources[0].source_type': 'already: the source is the evaluating authority\'s own publication, typed "evaluation_report" and marked as establishing the evaluation (the vocabulary has no other code for it)',
    'outcome (as stated by the report)': 'already: outcome_stated holds the same sentence' } },
  'EV-6DB321A2': {
    set: { tested_from: '2026-07-25' },
    handled: { 'links (proposed)': `noted: ${LINK_NOTE('EV-717705FB (the later AISI report, alignment investigation of 23 Oct 2026)')}` },
    notes: [LINK_NOTE('EV-717705FB (the later AISI report, alignment investigation of 23 Oct 2026)')] },
  'EV-9692281F': {
    set: { methodology_status: 'stated', methodology_source: CBSA_PDF },
    handled: {
      'evaluation stage (note)': 'already: the evaluation type is "peer review"; the stage (before deployment) has no field of its own and is not added to our text',
      'version_status, configuration_status, benchmark_status, sample_status, population_status, task_status, results_status, uncertainty_status, replication_status': 'already: all nine are "not_stated" in the record' } },
  'EV-EE875305': { handled: {
    independence: 'already: independence is "not_stated" (the bracketed explanation has no field; independence_text is for a quotation)',
    'limitations_status / limitations_text': 'already: limitations stay "not_stated"; the summary says the post lists no vulnerabilities or figures' } },
  'AM-1B8D8771': { handled: { ...outcomeSame, practical_status: 'already: practical_status is "not_assessed"', ...RELATED('IM-18C4CB, EN-3A56592B') }, notes: [LINK_NOTE('IM-18C4CB, EN-3A56592B')] },
  'AM-248897B9': {
    set: {
      title: 'European Ombudsman: complaint about maladministration by an EU institution, body or agency',
      time_limits_source: OMB, eligibility_source: OMB,
      procedure_status: 'stated', procedure_text: 'The complainant must first have contacted and tried to resolve the matter with the institution in question.', procedure_source: OMB,
      sector_scope: 'specific_sectors', sectors: ['public_administration'], sector_source: OMB },
    handled: {
      'procedure_status / procedure_text': 'applied: procedure_status "stated" with the quoted sentence and the page as its source',
      'sector_scope / sectors': 'applied: sector_scope "specific_sectors", sectors public_administration (EU institutions only, as the summary says)',
      sector_scope: 'applied: sector_scope "specific_sectors", sectors public_administration' } },
  'AM-35F35A6A': {},
  'AM-370EC0FE': {},
  'AM-3D91E028': {
    set: { remedy_types: ['order_to_comply', 'other'], outcome_people_note: 'not stated (new subscribers between 1 January 2021 and 31 December 2023 are to be notified)' },
    append: ['The charges are the FTC\'s allegations; in the consent agreement the company neither admits nor denies them, except as stated in the order.'],
    sources: [{ match: FTC_DNP_ORDER, set: { role: 'establishes_status' } }],
    handled: { ...outcomeSame, people_covered: 'applied: outcome_people_note (no number is stated)', 'summary (add subject\'s position)': 'applied: the company\'s position appended to the summary', ...RELATED('IM-9305F1') },
    notes: [LINK_NOTE('IM-9305F1')] },
  'AM-3FC049AE': {
    set: {
      outcome_type: 'compensation', outcome_other_types: ['settlement'], outcome_date: '2026-06-23',
      outcome_status: 'settlement approved by the court; fixed payments expected about October 2026 to February 2027; payments made so far not stated',
      outcome_amount: 475000000, outcome_currency: 'AUD',
      outcome_amount_note: 'Compensation sum of the settlement (out of which the court allowed AUD 35 million to the litigation funder); with legal costs and administration the Commonwealth is to pay up to AUD 548.5 million; fixed payments of AUD 1,000 or AUD 1,750 per person by category',
      outcome_people_note: 'not stated',
      outcome_source_url: ROBO_ORDER, outcome_source_quote: 'Pursuant to s 33V of the Act, the settlement of the proceeding be approved' },
    replace: [['summary', 'Under it the Commonwealth pays AUD 548.5 million:', 'Under it the Commonwealth is to pay up to AUD 548.5 million:']],
    append: ['The administrator\'s page describes the funder\'s share as 15%, while the court\'s order fixes the funding commission at AUD 35 million.'],
    sources: [
      { match: ROBO_ORDER, set: { role: 'establishes_status', title: 'Federal Court of Australia, VID1252/2019, order of 23 June 2026 (Robodebt settlement; copy published by the Scheme Administrator)' } },
      { match: ROBO_FCA, set: { title: 'Federal Court of Australia, [2026] FCA 1029 (Robodebt settlement): the court\'s own address, not opened (HTTP 403); read as the copy listed below', quote: null, ok: false, http_status: 403 } },
      { match: ROBO_JUDG, set: { title: 'Federal Court of Australia, [2026] FCA 1029 of 23 June 2026 (Robodebt settlement; copy published by the Scheme Administrator)' } }],
    handled: {
      summary: 'applied: "pays" replaced by "is to pay up to" (judgment: "is to pay up to $548.5 million")',
      'summary (add)': 'applied: the funder\'s-share discrepancy appended to the summary',
      [`sources[url=${ROBO_FCA}]`]: 'applied: kept only as a citation of the court\'s address, marked not opened; its stored quote "not opened" and check mark removed',
      'sources[2].title / sources[3].title': 'applied: titles cite the court reference only, without the lead applicant\'s name',
      outcome_kind: 'applied: outcome_type compensation (settlement as a further code)', outcome_date: 'applied', outcome_status: 'applied', outcome_currency: 'applied',
      outcome_amount: 'applied: 475,000,000 as the amount; the total and the fixed payments in the amount note',
      people_covered: 'applied: outcome_people_note "not stated"', ...RELATED('IM-DD9A26') },
    notes: [LINK_NOTE('IM-DD9A26')] },
  'AM-5A168153': { handled: {
    remedies_text: 'already: remedies_text is that sentence (B: keep)',
    'sources[0].quote and remedies_text': 'already: the stored quotation and remedies_text are the sentence without the footnote mark, the same text as A\'s',
    'remedy_types (note)': 'already: remedy_types "compensation_paid" (labelled "Compensation"); outcome_status says the offer is announced and payments made so far are not stated',
    ...outcomeSame, ...RELATED('IM-A8BB18, EN-58C4FD50') }, notes: [LINK_NOTE('IM-A8BB18, EN-58C4FD50')] },
  'AM-5E1EF7FE': {
    set: { remedy_types: ['compensation_paid', 'order_to_comply'] },
    handled: {
      remedy_types: 'applied: "mediation" removed (the release reports a consent decree settling a lawsuit, not mediation)',
      'institution_name / mechanism (note)': 'already: the institution stays the EEOC and the summary says the remedy is a consent decree settling its suit',
      ...outcomeSame, ...RELATED('IM-02197F, EN-2A4534BD') }, notes: [LINK_NOTE('IM-02197F, EN-2A4534BD')] },
  'AM-652F8684': {},
  'AM-6E3EF2E8': {
    set: { mechanism_type: 'other', other_types: ['compensation'] },
    handled: { mechanism_type: 'applied: mechanism_type "other" (a reversal by the government on its own initiative), other_types compensation', ...outcomeSame, ...RELATED('IM-A8BB18, EN-58C4FD50') },
    notes: [LINK_NOTE('IM-A8BB18, EN-58C4FD50')] },
  'AM-7786B254': { handled: { 'remedy_types': 'already: remedy_types is "other"; the summary says the agency withdrew the system and the authority gave no order', ...outcomeSame, ...RELATED('IM-812AEE') }, notes: [LINK_NOTE('IM-812AEE')] },
  'AM-A6AD6A20': {
    set: {
      title: 'Bundesbeauftragte für den Datenschutz und die Informationsfreiheit (BfDI): complaint about a data protection infringement (Art. 77 DSGVO, § 60 BDSG)',
      eligibility_status: 'stated', eligibility_text: 'Der BfDI ist für die Verarbeitungen folgender Stellen zuständig:', eligibility_source: BFDI,
      time_limits_status: 'stated', time_limits_text: 'Dabei hat die Datenschutzbehörde Sie spätestens nach drei Monaten über den Verfahrensstand zu informieren.', time_limits_source: BFDI },
    handled: {
      legal_basis_status: 'not applied: the only source naming the legal basis is the BfDI page, which is also the source of the practical availability; the database keeps the two apart (constraint acc_practice_separate_from_law: the practical source must not be the legal-basis source) and the official texts of the DSGVO and the BDSG were not opened by the judges. The legal basis stays \"not yet checked\"; the title names Art. 77 DSGVO and § 60 BDSG as the page does.',
      legal_basis_instrument: 'not applied: the only source naming the legal basis is the BfDI page, which is also the source of the practical availability; the database keeps the two apart (constraint acc_practice_separate_from_law: the practical source must not be the legal-basis source) and the official texts of the DSGVO and the BDSG were not opened by the judges. The legal basis stays \"not yet checked\"; the title names Art. 77 DSGVO and § 60 BDSG as the page does.',
      legal_basis_source: 'not applied: the only source naming the legal basis is the BfDI page, which is also the source of the practical availability; the database keeps the two apart (constraint acc_practice_separate_from_law: the practical source must not be the legal-basis source) and the official texts of the DSGVO and the BDSG were not opened by the judges. The legal basis stays \"not yet checked\"; the title names Art. 77 DSGVO and § 60 BDSG as the page does.',
      'legal_basis_status / legal_basis_instrument / legal_basis_provision': 'not applied: the only source naming the legal basis is the BfDI page, which is also the source of the practical availability; the database keeps the two apart (constraint acc_practice_separate_from_law: the practical source must not be the legal-basis source) and the official texts of the DSGVO and the BDSG were not opened by the judges. The legal basis stays \"not yet checked\"; the title names Art. 77 DSGVO and § 60 BDSG as the page does.',
      'eligibility_status / eligibility_text': 'applied: stated, with the page\'s sentence on the bodies the BfDI is competent for',
      'time_limits_status / time_limits_text': 'applied: stated (the authority\'s duty to inform within three months; not a deadline for the complainant, as the summary says)' } },
  'AM-B72EE208': {
    set: { outcome_status: 'proposed order as announced; the FTC case page lists a stipulated order dated 8 March 2024; entry by the court not confirmed' },
    replace: [['summary', 'that approval was not confirmed in this round.', 'the FTC\'s case page (E.D. Pa., No. 2:23-cv-5023) lists a "Stipulated Order for Permanent Injunction and Other Relief" dated 8 March 2024; that document was not read for this record.']],
    append: ['The release states no admission by the company; the charges are the FTC\'s allegations.'],
    sources: [{ add: { url: 'https://www.ftc.gov/legal-library/browse/cases-proceedings/2023190-rite-aid-corporation-ftc-v', title: 'Rite Aid Corporation, FTC v. (FTC case page)', publisher: 'Federal Trade Commission', source_type: 'decision', role: 'supporting', quote: 'Stipulated Order for Permanent Injunction and Other Relief', date: null, language: 'en' } }],
    handled: {
      'sources (add)': 'applied: the FTC case page added as a supporting source',
      summary: 'applied: the sentence on the stipulated order of 8 March 2024 replaces "that approval was not confirmed in this round"',
      'summary (add subject\'s position)': 'applied: the company\'s position appended to the summary',
      outcome_kind: OUTCOME_SAME, outcome_date: OUTCOME_SAME, outcome_amount: OUTCOME_SAME, outcome_currency: OUTCOME_SAME, people_covered: OUTCOME_SAME,
      outcome_status: 'applied: A\'s wording, naming the stipulated order listed on the case page', ...RELATED('IM-CD85B5') },
    notes: [LINK_NOTE('IM-CD85B5')] },
  'AM-DA166DA2': { handled: { formal_status: 'already: formal_status "adopted_not_yet_applicable" with status_as_of 2026-12-08 (the change after 9 December 2026 is for the next check, not written ahead)' } },
  'AM-DBDCBA65': {},
  'AM-F292D1E7': {
    replace: [['summary', 'and compensation is a separate right against the Union institution (Article 65).',
      'and compensation is a separate right against the Union institution or body (Article 65), claimed before the Court of Justice of the European Union (Article 64), not something the EDPS awards.']],
    handled: { 'summary (wording)': 'applied: the summary says compensation is claimed before the Court of Justice, not awarded by the EDPS' } },
  'AM-FD4E084F': {
    replace: [['summary', 'can also bring a civil action for damages against a responsible party (section 99).', 'can also bring a civil action for damages against a responsible party in court (section 99); compensation is not awarded by the Regulator.']],
    handled: { 'remedy_types (note)': 'applied: remedy_types keeps compensation; the summary says it is a civil action for damages in court under section 99, not an award by the Regulator' } },
};

const canon = (v: unknown) => JSON.stringify(v ?? null);
const baseOf = (field: string) => field.split(' ')[0]!;
const srcMatch = /^sources\[(?:url=(.+)|(\d+))\]\.(role|publisher|source_type|title|quote)$/;

export interface FixOutcome { field: string; from: string; disposition: string }
export interface Outcome { id: string; line: number; decision: string; before: string; after: string; changed: string[]; fixes: FixOutcome[]; note?: string }

/** The disposition of each fix (throws on a fix the plan does not cover). */
function dispositions(def: ObservatoryDef, d: Decision, cur: FullRecord, plan: Plan, fields: Record<string, unknown>, sources: ObsSource[] | null): FixOutcome[] {
  const fieldNames = new Set(def.fields.map((f) => f.name));
  return d.fixes.map((f) => {
    const out = (disposition: string) => ({ field: f.field, from: f.from, disposition });
    if (plan.handled?.[f.field]) return out(plan.handled[f.field]!);
    const m = srcMatch.exec(f.field);
    if (m) {
      const list = sources ?? cur.sources;
      const s = m[1] ? list.find((x) => x.url === m[1]) : list[Number(m[2])];
      if (!s) throw new Error(`${d.id}: source of ${f.field} not found`);
      const prop = m[3] as keyof ObsSource;
      if (canon(s[prop]) === canon(f.value)) return out(sources ? `applied: ${String(prop)} = ${String(f.value)}` : `already: ${String(prop)} is ${String(f.value)}`);
      throw new Error(`${d.id}: ${f.field} = ${String(f.value)} has no plan (the source has ${String(s[prop])})`);
    }
    const base = baseOf(f.field);
    if (fieldNames.has(base) && base === f.field) {
      const def1 = def.fields.find((x) => x.name === base)!;
      let v: unknown; try { v = cleanValue(def1, f.value); } catch { throw new Error(`${d.id}: ${f.field} value is not a value of the field and has no plan`); }
      if (base in fields) { if (canon(fields[base]) !== canon(v)) throw new Error(`${d.id}: ${f.field}: planned value differs from the judges' value without a disposition`); return out(`applied: ${base} written`); }
      if (canon(cur[base]) === canon(v)) return out('already: the record holds this value');
      throw new Error(`${d.id}: ${f.field} differs from the record and has no plan`);
    }
    throw new Error(`${d.id}: no disposition for the fix "${f.field}"`);
  });
}

async function applyOne(db: Db, d: Decision, dry: boolean): Promise<Outcome> {
  const def = observatory(d.id.startsWith('EV-') ? 'evaluations' : 'accountability')!;
  const cur = await loadRecord(db, def, d.id);
  if (!cur) throw new Error(`${d.id}: not in the database`);
  const before = cur.state as string;
  const prov = provenanceOf(d);
  const holds = (await db.query<{ id: number; state: string }>(`SELECT id::int AS id, state FROM pub_holds WHERE subject_type = 'obs_records' AND subject_id = $1 ORDER BY id`, [d.id])).rows;
  const by = { name: ACTOR, staffId: null };

  if (d.decision === 'reject') {
    if (d.fixes.length) throw new Error(`${d.id}: a reject with fixes`);
    let after = before === 'unpublished' || before === 'rejected' ? before : ((cur as any).first_published_at ? 'unpublished' : 'rejected');
    if (!dry) {
      if (before !== 'rejected' && before !== 'unpublished') {
        if (before === 'published') throw new Error(`${d.id}: published; a reject would need an unpublish with a reason`);
        // a record published once and withdrawn to review by an audit becomes unpublished (with the reason), not rejected
        after = (await rejectByDecision(db, def, d.id, { by: ACTOR, reason: `Rejected by the independent judges (owner decision 17 of 8 Dec 2026; not published, kept): ${d.reason}`, reference: prov })).state;
        await audit({ db }, STAFF, `rejected a candidate of the ${def.plural} observatory (independent judges, owner decision 17; kept, not deleted)`, d.id, { reason: d.reason.slice(0, 1500), line: d.line, basis: d.basis });
      }
      for (const h of holds) if (h.state !== 'rejected') await decideHold(db, h.id, 'rejected', by, `Rejected by the independent judges (${prov}).`);
    }
    return { id: d.id, line: d.line, decision: d.decision, before, after, changed: [], fixes: [], note: d.reason.slice(0, 300) };
  }

  // publish: build the patch
  const plan = PLANS[d.id] ?? {};   // no plan: every fix must already be in the record (dispositions checks)
  const fieldNames = new Set(def.fields.map((f) => f.name));
  const fields: Record<string, unknown> = {};
  // plain field fixes whose value is a value of the field (written unless the plan handles the fix otherwise)
  for (const f of d.fixes) if (fieldNames.has(f.field) && !plan.handled?.[f.field]) {
    try { fields[f.field] = cleanValue(def.fields.find((x) => x.name === f.field)!, f.value); } catch { /* a prose instruction: needs a plan entry (dispositions throws) */ }
  }
  Object.assign(fields, plan.set ?? {});
  let summary = String(fields.summary ?? cur.summary ?? '');
  for (const [field, oldT, newT] of plan.replace ?? []) {
    if (field !== 'summary') throw new Error(`${d.id}: replace only on the summary`);
    if (summary.includes(newT)) continue;
    if (summary.split(oldT).length !== 2) throw new Error(`${d.id}: the text to replace was not found exactly once: ${oldT}`);
    summary = summary.replace(oldT, newT);
  }
  for (const s of plan.append ?? []) if (!summary.includes(s)) summary = `${summary.trim()} ${s}`;
  if (summary !== (cur.summary ?? '')) fields.summary = summary;
  let sources: ObsSource[] | null = null;
  // a source role or publisher fixed by the judges (a plain value) is written as it stands
  const srcFixes = d.fixes.filter((f) => !plan.handled?.[f.field]).map((f) => [f, srcMatch.exec(f.field)] as const)
    .filter(([f, m]) => m && ((m[3] === 'role' && ['establishes_status', 'supporting'].includes(String(f.value))) || m[3] === 'publisher'));
  if (plan.sources?.length || srcFixes.length) {
    sources = cur.sources.map((s) => ({ ...s }));
    for (const [f, m] of srcFixes) {
      const i = m![1] ? sources.findIndex((x) => x.url === m![1]) : Number(m![2]);
      if (!sources[i]) throw new Error(`${d.id}: source of ${f.field} not found`);
      sources[i] = { ...sources[i]!, [m![3]!]: f.value };
    }
    for (const e of plan.sources ?? []) {
      if ('add' in e) { if (!sources.some((s) => s.url === e.add.url)) sources.push({ ...e.add, position: sources.length } as ObsSource); continue; }
      const i = sources.findIndex((s) => s.url === e.match);
      if (i < 0) throw new Error(`${d.id}: source ${e.match} not found`);
      sources[i] = { ...sources[i]!, ...e.set };
    }
    if (canon(sources) === canon(cur.sources)) sources = null;
  }
  const settle = `Decided by the independent judges (${prov}): published; not yet reviewed by a person.`;
  const notes = [...(plan.notes ?? []), settle].filter((n) => !String(cur.editor_notes ?? '').includes(n));
  if (notes.length) fields.editor_notes = [cur.editor_notes, ...notes].filter(Boolean).join('\n\n');
  const fixes = dispositions(def, d, cur, plan, fields, sources);
  // only what differs from the record
  for (const k of Object.keys(fields)) if (canon(fields[k]) === canon(cur[k] ?? (Array.isArray(fields[k]) ? [] : null))) delete fields[k];
  const changed = [...Object.keys(fields).filter((k) => k !== 'editor_notes'), ...(sources ? ['sources'] : [])];
  if (dry) return { id: d.id, line: d.line, decision: d.decision, before, after: 'published', changed, fixes };

  const note = `Fixes of the independent judges applied (${prov}). ${changed.length ? `Changed: ${changed.join(', ')}.` : 'No field changed: the record already holds the judges\' values.'} ${fixes.map((f) => `${f.field} [${f.from}]: ${f.disposition}`).join('; ')}`.slice(0, 3900);
  if (Object.keys(fields).length || sources) {
    await applyCheckCorrections(db, def, d.id, { fields, ...(sources ? { sources } : {}) }, ACTOR, note, { allowPublished: before === 'published' });
  }
  // a source the judges found not opened (HTTP 403): the check result is recorded on the source (writeSources keeps an
  // earlier check result, so it is written here, as the link checker writes it)
  for (const e of plan.sources ?? []) if ('match' in e && e.set?.ok === false) {
    await db.query(`UPDATE obs_sources SET ok = false, http_status = $3, last_checked = $4::date WHERE record_id = $1 AND url = $2 AND ok IS DISTINCT FROM false`, [d.id, e.match, e.set.http_status ?? null, TODAY]);
  }
  if (before !== 'published') {
    try {
      await publishByOwnerDecision(db, def, d.id, { approver: APPROVER, publisher: PUBLISHER, checkedOn: TODAY,
        relaxRequired: DECISION_RELAXED_REQUIRED[def.dataset] ?? [], relaxItems: DECISION_RELAXED_ITEMS[def.dataset] ?? [],
        reference: `docs/prompts/OWNER-DECISIONS-2026-12-08.md, decision 17; ${REL} line ${d.line} (judges A and B, tie-breaker)`,
        note: `Published under owner decision 17 (no human review queue) after the decision of the independent judges: not yet reviewed by a person. ${prov}.` });
    } catch (e) {
      if (e instanceof ObservatoryError) throw new Error(`${d.id}: not published: ${e.code} ${JSON.stringify((e.extra as any)?.open ?? e.extra)}`);
      throw e;
    }
  }
  for (const h of holds) if (h.state !== 'published') await decideHold(db, h.id, 'published', by, `Published under owner decision 17 (${prov}); not yet reviewed by a person.`);
  await audit({ db }, STAFF, before === 'published'
    ? `corrected a published record of the ${def.plural} observatory with the fixes of the independent judges (owner decision 17; not yet reviewed by a person)`
    : `published a candidate of the ${def.plural} observatory (independent judges, owner decision 17; not yet reviewed by a person)`, d.id, { fields: changed, line: d.line, basis: d.basis });
  return { id: d.id, line: d.line, decision: d.decision, before, after: 'published', changed, fixes };
}

/** No private individual's name in any record of the file (fields, sources, claims). */
async function checkNames(db: Db, ids: string[]) {
  const hits: string[] = [];
  for (const id of ids) {
    const def = observatory(id.startsWith('EV-') ? 'evaluations' : 'accountability')!;
    const r = await loadRecord(db, def, id);
    const text = JSON.stringify(r);
    for (const n of PRIVATE_NAMES()) if (text.toLowerCase().includes(n.toLowerCase())) hits.push(`${id}: ${n}`);
  }
  return hits;
}

export async function applyEvalsRemedyAdjudication(db: Db, o: { log?: (s: string) => void; dry?: boolean } = {}) {
  const log = o.log ?? (() => {});
  const finals = readFinal();
  if (finals.length !== 29 || new Set(finals.map((x) => x.id)).size !== 29) throw new Error(`expected 29 unique decisions, found ${finals.length}`);
  const fixCount = finals.reduce((n, d) => n + (d.decision === 'publish' ? d.fixes.length : 0), 0);
  if (fixCount !== 179) throw new Error(`expected 179 fixes on the published records, found ${fixCount}`);
  for (const d of finals) if (d.redact_names?.length && !d.redact_names.every((n) => PRIVATE_NAMES().some((p) => n.includes(p)))) throw new Error(`${d.id}: a name to remove that the check does not know`);
  const out: Outcome[] = [];
  for (const d of finals) {
    const r = await applyOne(db, d, !!o.dry);
    out.push(r);
    log(`${d.id}: ${d.decision} ${r.before} → ${r.after}${r.changed.length ? ` (${r.changed.join(', ')})` : ''}`);
  }
  // Open duplicate pairs (deduplication engine) between two records of the file are settled by the same decisions, so the
  // admin duplicate screen no longer lists them as waiting: both published by the judges (whose publish test includes "not
  // a duplicate") → different; both kept unpublished as duplicates of another published record → related (nothing merged).
  const ids = finals.map((x) => x.id);
  const pairs = (await db.query<{ id: number; left_id: string; right_id: string; dataset: string }>(`SELECT id::int AS id, left_id, right_id, dataset FROM dd_candidates
      WHERE subject_type = 'obs_records' AND state IN ('open','deferred') AND left_id = ANY($1::text[]) AND right_id = ANY($1::text[]) ORDER BY id`, [ids])).rows;
  const finalOf = new Map(out.map((x) => [x.id, x.after]));
  for (const p of pairs) {
    const a = finalOf.get(p.left_id), b = finalOf.get(p.right_id);
    const lineOf = (id: string) => finals.find((x) => x.id === id)!.line;
    const decision = a === 'published' && b === 'published' ? 'different' as const : a !== 'published' && b !== 'published' ? 'related' as const : null;
    if (!decision) { log(`pair ${p.left_id} / ${p.right_id}: one published, one not; left open`); continue; }
    const reason = decision === 'different'
      ? `Both published as separate records by the independent judges (owner decision 17 of 8 Dec 2026; ${REL} lines ${lineOf(p.left_id)} and ${lineOf(p.right_id)}): each judge found the record in scope and not a duplicate (different provisions of the same text).`
      : `Both kept unpublished by the independent judges as duplicates of the published record AM-A8B18EBB (owner decision 17 of 8 Dec 2026; ${REL} lines ${lineOf(p.left_id)} and ${lineOf(p.right_id)}); nothing merged.`;
    if (!o.dry) {
      await decidePair(db, `rec-${p.id}`, { decision, reason }, { name: ACTOR, staffId: null }, [p.dataset]);
      await audit({ db }, STAFF, `settled a possible-duplicate pair (${decision}) under owner decision 17`, `${p.left_id}/${p.right_id}`, { pair: p.id, reason });
    }
    log(`pair ${p.left_id} / ${p.right_id}: ${decision}`);
  }
  const names = await checkNames(db, finals.map((x) => x.id));
  if (names.length) throw new Error(`private names found: ${names.join('; ')}`);
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const arg = (name: string) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
  const dry = process.argv.includes('--dry');
  const url = arg('--db') ?? process.env.DATABASE_URL;
  if (!url) { console.error('Give the database with --db or DATABASE_URL.'); process.exit(2); }
  const db = await openDb(url);
  try {
    const ids = readFinal().map((x) => x.id);
    const one = async (sql: string, p: unknown[] = []) => (await db.query<any>(sql, p)).rows;
    const countsOf = async () => ({
      evaluations: await one(`SELECT state, count(*)::int AS n FROM obs_records WHERE dataset = 'evaluations' GROUP BY 1 ORDER BY 1`),
      accountability: await one(`SELECT state, count(*)::int AS n FROM obs_records WHERE dataset = 'accountability' GROUP BY 1 ORDER BY 1`),
      holds_still_held: (await one(`SELECT count(*)::int AS n FROM pub_holds WHERE subject_id = ANY($1::text[]) AND state = 'held'`, [ids]))[0].n,
      open_review_tasks: await one(`SELECT queue, count(*)::int AS n FROM rev_tasks WHERE subject_id = ANY($1::text[]) AND state <> 'resolved' GROUP BY 1`, [ids]),
    });
    const before = await countsOf();
    const out = await applyEvalsRemedyAdjudication(db, { log: (s) => console.log(s), dry });
    const after: Record<string, unknown> = {};
    if (!dry) {
      const step = async (name: string, f: () => Promise<unknown>) => { try { after[name] = await f(); } catch (e) { after[name] = { error: (e as Error).message.slice(0, 300) }; } };
      await step('review_tasks', async () => { const { syncReview } = await import('../src/modules/review/sync.js'); await syncReview(db, 'adjudication-apply'); return { ok: true }; });
      await step('search', async () => { const { runSearchSync } = await import('../src/jobs/search-sync.js'); await runSearchSync(db, 'adjudication-apply'); return { ok: true }; });
    }
    const counts = await countsOf();
    const report = { date: TODAY, dry, actor: ACTOR, publisher: PUBLISHER, input: REL, outcomes: out, after, counts_before: before, counts,
      totals: { publish: out.filter((x) => x.decision === 'publish').length, reject: out.filter((x) => x.decision === 'reject').length,
        fixes: out.reduce((n, x) => n + x.fixes.length, 0),
        by_disposition: out.flatMap((x) => x.fixes).reduce((m: Record<string, number>, f) => { const k = f.disposition.split(':')[0]!; m[k] = (m[k] ?? 0) + 1; return m; }, {}) } };
    console.log(JSON.stringify({ totals: report.totals, counts_before: before, counts, after }, null, 1));
    if (arg('--report')) fs.writeFileSync(arg('--report')!, JSON.stringify(report, null, 1) + '\n');
  } finally { await db.close?.(); }
}
