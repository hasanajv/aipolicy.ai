// Applies the final decisions of the independent judges on the 76 held or candidate records of the Enforcement &
// Litigation tracker (enf_actions) — owner decision 17 of 8 Dec 2026: no human review queue; every held or candidate record
// gets a final publish/reject decision from independent judges.
//
//   npx tsx scripts/adjudication-apply-enforcement-2026-12-08.mts --db <DATABASE_URL> [--dry] [--report <file.json>]
//
// Input: data/research-2026-12/adjudication/enforcement-final.jsonl (one decision per record: 49 publish, 27 reject; judges
// A and B plus the tie-breaker; 279 merged fixes, 238 on the 49 published records). Every record is a candidate (one in
// review); none was published before.
//
// Every fix gets a recorded disposition (report: `fixes`): applied (the judges' value written; a prose instruction turned
// into the value or the wording it asks for, by the plan below), already in the record, or not applied with the reason (a
// database rule, a vocabulary without that code, a private individual's name). A fix with no disposition stops the run.
//
// How it writes (the observatory's own functions, so trails, record versions and the activity log are kept):
//   - publish: observatory/store.ts applyCheckCorrections (the fixes, the sources the judges opened, a summary where the
//     record had none: the fixed template of template-summary.ts plus the judges' sentence where they gave one; one record
//     version whose note carries the provenance: file, line, basis and each fix's disposition), then publishByOwnerDecision
//     by a bulk actor ending in "publication" (approval basis owner_decision: labelled "not yet reviewed by a person"), then
//     the holds (pub_holds) are decided 'published'.
//   - a publish that a rule refuses (the record's checklist: no official source; the monthly run-stamp gate; a private
//     individual's name that would have to be shown): the fixes are written all the same, the record stays a candidate
//     with the reason in its editor notes and on its hold (still held); the report lists it under refused_by_rule. No gate is
//     bypassed and no source is re-typed to pass the checklist.
//   - reject: the judges' proposed fixes (kept "so the record can be re-admitted") go into the editor notes, never into the
//     fields; rejectByDecision (state rejected with the reason; never deleted); holds decided 'rejected'.
//   - names of private individuals (redact_names, 17 records): removed from every field, source and claim of the record,
//     whatever the decision, and from the reason and notes written here; checked after the write. A web address that carries
//     a name cannot be changed: such a source is not shown (EN-B4B776FC) or the record is not published (EN-1B17CA5D).
//   - every decision: an activity-log line (admin_audit).
// Afterwards the unified review list (rev_tasks) and the search index are brought in step, so the admin review screens no
// longer list the decided records as waiting for the owner.
// Idempotent: a record already in its final state is left as it is.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../src/db.js';
import { openDb } from '../src/open-db.js';
import { audit } from '../src/admin/auth.js';
import '../src/modules/datasets/index.js';
import { observatory } from '../src/modules/observatory/registry.js';
import { applyCheckCorrections, cleanValue, loadRecord, publishByOwnerDecision, rejectByDecision, relaxedChecklist, ObservatoryError } from '../src/modules/observatory/store.js';
import type { FullRecord, ObsClaim, ObsSource } from '../src/modules/observatory/types.js';
import { decideHold } from '../src/modules/publishing/holds.js';
import { gateVerdict } from '../src/modules/publishing/monthly-gate.js';
import { DECISION_RELAXED_ITEMS, DECISION_RELAXED_REQUIRED, TEMPLATE_MARK, templateSummary } from '../src/modules/observatory/template-summary.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REL = 'data/research-2026-12/adjudication/enforcement-final.jsonl';
const FINAL = path.resolve(HERE, '..', REL);
export const ACTOR = 'import (adjudication 2026-12-08, owner decision 17: independent judges, not yet reviewed by a person)';
const PUBLISHER = 'Adjudication 2026-12-08 publication';   // a bulk actor (ends in "publication"): never a person's review
const STAFF = { id: null as unknown as string, name: ACTOR };
const APPROVER = 'Owner decision 17 of 8 December 2026 (no human review queue: final decision of independent judges)';
const TODAY = '2026-12-08';
const WITHHELD = '[name withheld: private individual]';
const def = () => observatory('enforcement')!;

interface Fix { field: string; value: unknown; quote?: string; from?: string }
interface Decision { id: string; decision: 'publish' | 'reject'; basis: string; reason: string; fixes: Fix[]; redact_names: string[]; line: number }
const readFinal = (): Decision[] => fs.readFileSync(FINAL, 'utf8').split('\n').map((l, i) => [l, i + 1] as const).filter(([l]) => l.trim()).map(([l, line]) => ({ ...JSON.parse(l), line }));
const provenanceOf = (d: Decision) => `owner decision 17 of 8 Dec 2026; ${REL} line ${d.line}; ${d.basis}`;

// ------------------------------------------------------------------ names of private individuals
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A name as a whole word; names of four letters or fewer ("Ke", "Park", "Kang") only with their capital, so that no
 *  ordinary word is touched. */
const nameRe = (n: string, flags = 'g') => new RegExp(`(?<![\\p{L}])${esc(n)}(?![\\p{L}])`, `${flags}u${n.length > 4 ? 'i' : ''}`);
function redact(s: string, names: string[]): string {
  let out = s;
  for (const n of [...names].sort((a, b) => b.length - a.length)) out = out.replace(nameRe(n), WITHHELD);
  return out;
}
const redactAny = (v: unknown, names: string[]): unknown => typeof v === 'string' ? redact(v, names) : Array.isArray(v) ? v.map((x) => redactAny(x, names)) : v;
/** A name inside a web address (lower case, words joined by - _ . / or %20): the address cannot be redacted. */
const urlHasName = (url: string, names: string[]) => names.some((n) => n.split(/[\s.]+/).filter((p) => p.length > 2 && !/^(iii|ms|mr)$/i.test(p))
  .some((p) => new RegExp(`(^|[^a-z])${esc(p.toLowerCase())}([^a-z]|$)`).test(decodeURIComponent(url).toLowerCase())));
/** Every place a name still stands in a record (fields, sources, claims, notes). */
function namesIn(r: FullRecord, names: string[]): string[] {
  const hits: string[] = [];
  const walk = (v: unknown, p: string) => {
    if (typeof v === 'string') { for (const n of names) if (nameRe(n, '').test(v)) hits.push(`${p}: ${n}`); if (/^https?:/.test(v) && urlHasName(v, names)) hits.push(`${p}: name in the address`); }
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${p}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, p ? `${p}.${k}` : k);
  };
  walk(r, '');
  return hits;
}

// ------------------------------------------------------------------ the plans
type SrcEdit = { add: ObsSource } | { match: string; set: Partial<ObsSource> } | { remove: string; why: string };
interface Plan {
  /** One disposition per fix, in the file's order: 'A' (the judges' value written as it stands), 'K' (the record already
   *  holds it; checked), or a text starting "applied:", "already:", "not applied:" or "noted:". */
  disp: string[];
  /** Values written (a prose fix turned into a value, or a value that follows from a fix). */
  set?: Record<string, unknown>;
  /** Fields completed from what the judges' fixes state, where a required field was empty (reported apart). */
  extra?: Record<string, { value: unknown; why: string }>;
  /** [field, old, new]: a replacement in the record's current text (old found exactly once, or new already there). */
  replace?: [string, string, string][];
  /** Sentences appended to a text field (skipped when already there). */
  append?: Record<string, string[]>;
  sources?: SrcEdit[];
  /** A reason the record cannot be published whatever the checklist says (a private individual's name). */
  refuse?: string;
}
const A = 'A', K = 'K';
const src = (url: string, source_type: string, role: string, title: string, quote: string | null = null, language: string | null = 'en', publisher: string | null = null): ObsSource =>
  ({ url, source_type, role, title, quote, language, publisher, date: null } as ObsSource);
const DATE_NOTE = (what: string) => `applied: the date of ${what}; the note on the date is in the record's text`;
const MAIN_DATE = 'not applied: the main date is set by rule from the decision date, else the opening date (the tracker\'s normalise rule, applied on every write); the decision date is not stated, so the main date stays the opening date. The publication date is said in the summary instead';
const NO_UNKNOWN_APPEAL = 'applied as "none_known" (No appeal known): the appeal vocabulary has no "unknown"; no appeal is confirmed by a source the judges opened';
const NOT_FINAL_RULE = 'not applied: a matter that is not final (investigation, complaint, preliminary finding, under appeal) has the final status "pending" by rule (normalise); the record\'s text says what is not known';
const DECIDED_NO_NONE = 'already: the finding is "no_violation" (No violation found or claim rejected), which says the claim was dismissed; "none" is reserved for matters no body has decided (database rule of migration 067)';
const UNKNOWN_FINAL = 'applied: final status "unknown" (follows from the corrected status: the sources do not show whether the matter is final)'; void UNKNOWN_FINAL;   // kept for the record of the decision text

const PLANS: Record<string, Plan> = {
  'EN-1B17CA5D': {
    disp: ['not applied: the address of the regulator\'s statement carries the surname of the solicitor, a private individual whose name the judges removed; it can be shown neither as the official decision nor as a source', A, A, A, A],
    refuse: 'Not published: the only official source the judges opened (the Victorian Legal Services Board\'s statement) has the solicitor\'s surname in its web address, and a private individual\'s name may not appear in any public field (owner decision 17). Without it the record has only a press source, so its checklist (an official source) refuses it as well. Re-admit when an official address without the name is found.',
  },
  'EN-8C30D4A3': {
    disp: [A, A, A, A, A, A],
    sources: [{ add: src('https://www.bccourts.ca/jdb-txt/sc/24/02/2024BCSC0285cor1.htm', 'court_judgment', 'official_decision', 'Supreme Court of British Columbia, 2024 BCSC 285, reasons for judgment of 20 February 2024', 'two non-existent cases, which were discovered subsequently to have been invented by ChatGPT', 'en', 'Courts of British Columbia') }],
  },
  'EN-8FDE3FCE': {
    disp: ['applied: the address (its note "copy of the judgment" is in the source\'s title); added as the official source',
      'applied: case number, court and date; the neutral citation "[2025] ZAGPPHC 29" is not confirmed, so it is not used and is also taken out of the title',
      'applied: added as a supporting press source', A, A],
    set: { official_decision_url: 'https://iej.org.za/wp-content/uploads/2025/01/IEJ_Social-Relief-of-Distress-Grants_HC-judgment.pdf',
      case_reference: 'Case no. 071891/2023, High Court of South Africa, Gauteng Division, Pretoria (judgment of 23 January 2025)' },
    replace: [['title', ', [2025] ZAGPPHC 29', ' (High Court of South Africa, Gauteng Division, Pretoria, case 071891/2023)']],
    extra: { authority_name: { value: 'High Court of South Africa, Gauteng Division, Pretoria', why: 'the court named in the judges\' case reference (the field was empty and is required)' } },
    sources: [
      { add: src('https://iej.org.za/wp-content/uploads/2025/01/IEJ_Social-Relief-of-Distress-Grants_HC-judgment.pdf', 'court_judgment', 'official_decision', 'High Court of South Africa, Gauteng Division, Pretoria, case 071891/2023, judgment of 23 January 2025 (copy published by the Institute for Economic Justice)', 'IN THE HIGH COURT OF SOUTH AFRICA GAUTENG DIVISION, PRETORIA Case Number: 071891/2023') },
      { add: src('https://dailymaverick.co.za/article/2026-08-26-srd-grant-battle-reaches-supreme-court-of-appeal-as-state-challenges-historic-judgment', 'press', 'supporting', 'SRD grant battle reaches Supreme Court of Appeal as state challenges historic judgment (Daily Maverick, 26 August 2026)', 'Treasury has set out in considerable detail that it cannot afford to do more.', 'en', 'Daily Maverick') }],
  },
  'EN-06209FA4': {
    disp: [DATE_NOTE('the court\'s press release (12 June 2026); the date of the decision itself is not published'), A, A,
      'applied in wording, not as a code: the status vocabulary has no code for interim relief ("preliminary finding" is an authority\'s provisional view); the record keeps "Decision or judgment" with final status "pending" and appeal "possible", and its title and outcome say it is an interim injunction that is not final'],
    set: { decided_on: '2026-06-12' },
    append: { outcome: ['This is interim relief, not a judgment on the merits; it is not final and can be challenged.', 'The date shown as decided is that of the court\'s press release (12 June 2026); the date of the decision itself is not published.'] },
  },
  'EN-09C9496F': {
    disp: ['applied: no amount (the two judgments are proposed and partly suspended; the 20.9 million figure is in no source); the two figures are kept in the outcome text, as the method says for a proposed amount',
      'applied: the outcome now says the orders are proposed and their entry by the court is not confirmed; the ban and the two partly suspended judgments stay in the text',
      'already: the alleged violation is written as the FTC\'s allegation ("Alleged …; settled")', K],
    set: { sanction_amount: null, sanction_currency: null,
      outcome: 'Proposed stipulated final orders (Commission vote 3-0); entry by the court not confirmed: permanent industry ban; monetary judgments of USD 13.6 million and USD 7.3 million, partly suspended for inability to pay.' },
  },
  'EN-14D1AB4B': {
    disp: [A, 'applied: the four recipients named as the eSafety release names them, and the summary says the notices require information and are not a finding of a breach', K,
      'applied: added as a supporting press source (a republication of the release)'],
    replace: [['summary', 'Character Technologies, Glimpse.AI (Nomi), Chai Research and Chub AI', 'Character Technologies, Inc., Glimpse.AI, Chai Research Corp and Chub AI Inc.'],
      ['summary', 'No violation was found.', 'The notices require information; they are not a finding of a breach.']],
    sources: [{ add: src('https://thesector.com.au/2025/10/24/esafety-requires-providers-of-ai-companion-chatbots-to-explain-how-they-are-keeping-aussie-kids-safe', 'press', 'supporting', 'eSafety requires providers of AI companion chatbots to explain how they are keeping Aussie kids safe (republication of the eSafety release, The Sector, 24 October 2025)', 'Notices were given to Character Technologies, Inc.', 'en', 'The Sector') }],
  },
  'EN-15FC30C8': {
    disp: ['applied: 2025-06-03, the date of the AEPD\'s publication; the appeal note says the decision date is not stated', K, A],
    set: { decided_on: '2025-06-03' },
  },
  'EN-19946681': {
    disp: ['applied: added as the official source (the Civil Rights Division\'s case page)', A, A, K, K,
      'applied: B\'s wording; the court\'s approval and final judgment of 27 June 2022 are kept because judge A confirmed them from the DOJ case page ("On June 27, 2022, the court approved the parties\' settlement agreement and entered a final judgment")',
      'applied: added as a supporting press source'],
    set: { outcome: 'Settlement announced 21 June 2022; on 27 June 2022 the court approved it and entered a final judgment: Special Ad Audience tool ended for housing ads; new ad-delivery system subject to DOJ approval, independent review and court oversight; civil penalty of USD 115,054 (the statutory maximum).' },
    sources: [
      { add: src('https://www.justice.gov/crt/case/united-states-v-meta-platforms-inc-fka-facebook-inc-sdny', 'authority_announcement', 'official_decision', 'United States v. Meta Platforms, Inc. (f/k/a Facebook, Inc.) (S.D.N.Y.): case page of the Civil Rights Division, US Department of Justice', 'On June 27, 2022, the court approved the parties\' settlement agreement and entered a final judgment', 'en', 'US Department of Justice') },
      { add: src('https://www.propublica.org/article/facebook-doj-advertising-discrimination-settlement', 'press', 'supporting', 'Facebook settlement with the Department of Justice over discriminatory housing ads (ProPublica)', 'overseen by the court', 'en', 'ProPublica') }],
  },
  'EN-1C2F156B': {
    disp: ['applied: the address (its note "copy of the order" is in the source\'s title); added as the official source', A, A, DECIDED_NO_NONE],
    set: { official_decision_url: 'https://reason.com/wp-content/uploads/2025/05/WaltersvOpenAISJOrder.pdf' },
    sources: [{ add: src('https://reason.com/wp-content/uploads/2025/05/WaltersvOpenAISJOrder.pdf', 'court_judgment', 'official_decision', 'Superior Court of Gwinnett County, Georgia, Civil Action No. 23-A-04860-2: order granting summary judgment, 19 May 2025 (copy published by Reason)', 'GWINNETT COUNTY, GEORGIA 23-A-04860-2 5/19/2025') }],
  },
  'EN-201439AC': {
    disp: ['applied: added as a supporting source (the plaintiff union\'s release of 10 October 2017)', A, K, A],
    sources: [{ add: src('https://www.aft.org/press-release/federal-suit-settlement-end-value-added-measures-teacher-termination-houston', 'ngo_report', 'supporting', 'Federal Suit Settlement: End of Value-Added Measures for Teacher Termination in Houston (American Federation of Teachers, press release, 10 October 2017)', 'use value-added scores to terminate a teacher', 'en', 'American Federation of Teachers') }],
  },
  'EN-31715B95': {
    disp: ['applied: added as the official source (Légifrance)', K, A,
      'applied: the title gives the penalty-payment decision as SAN-2023-005 with both dates (17 April 2023 on Légifrance; 13 April 2023 in the CNIL\'s communication as reported)',
      'applied: the Le Monde link (not reachable) is replaced by the TechCrunch article the judges opened (press, supporting)', A],
    set: { title: 'CNIL and Clearview AI: decision of 17 Oct 2022; penalty-payment decision SAN-2023-005 (17 Apr 2023 on Légifrance; 13 Apr 2023 per the CNIL, as reported)' },
    extra: { authority_name: { value: 'Commission nationale de l\'informatique et des libertés (CNIL)', why: 'the authority named in the title and in the official decision the judges added (the field was empty and is required)' } },
    sources: [
      { remove: 'https://www.lemonde.fr/pixels/article/2023/05/10/clearview-ai-devra-payer-5-2-millions-d-euros-pour-ne-s-etre-pas-conformee-a-une-decision-de-la-cnil_6172797_4408996.html', why: 'not reachable; replaced by the judges' },
      { add: src('https://www.legifrance.gouv.fr/cnil/id/CNILTEXT000047527412', 'official_decision', 'official_decision', 'CNIL, délibération SAN-2023-005 du 17 avril 2023 (liquidation de l\'astreinte, Clearview AI) (Légifrance)', 'Délibération SAN-2023-005 du 17 avril 2023', 'fr', 'Légifrance') },
      { add: src('https://techcrunch.com/2023/05/10/clearview-ai-another-cnil-gspr-fine', 'press', 'supporting', 'Clearview AI hit with another CNIL fine (TechCrunch, 10 May 2023)', 'The overdue penalty payment of €5.2 million has been issued by the French regulator, the CNIL.', 'en', 'TechCrunch') }],
  },
  'EN-33B93C36': {
    disp: ['already: no decision date is recorded (the resolution is undated)', 'already: the summary says the fine rests on Article 35 and the Article 9 charge was closed (archived)', MAIN_DATE, K],
    append: { summary: ['The resolution is undated; the agency published its summary of it on 17 November 2026.'] },
  },
  'EN-41B20018': {
    disp: [DATE_NOTE('the authority\'s announcement (30 September 2025); the date of the fine notice is not published'), K, 'already: appeal status "none_known" (No appeal known; the vocabulary has no "none")', 'already: final status "final" (the outcome and appeal note say the company accepted the fine notice)'],
    set: { decided_on: '2025-09-30' },
    append: { outcome: ['The date shown as decided is that of the authority\'s announcement (30 September 2025); the date of the fine notice is not published.'] },
  },
  'EN-435A00C0': {
    disp: [K, 'already: no decision date is recorded (the resolution carries no signature date)', A, MAIN_DATE, K],
    append: { summary: ['The resolution is undated (issued after 3 September 2025).'] },
  },
  'EN-520A2908': {
    disp: ['applied: the summary (the record had none) is the fixed template plus the judges\' sentence on the order of 21 May 2025 and that the allegations were never tried', A, K, K,
      'applied: both added as supporting press sources', A],
    append: { summary: ['A court order of 21 May 2025 let most of the claims proceed and dismissed the claim of intentional infliction of emotional distress. An agreement to settle was later reported; the allegations were never tried.'] },
    sources: [
      { add: src('https://news.bloomberglaw.com/litigation/character-ai-google-agree-to-settle-teen-chatbot-harm-lawsuits', 'press', 'supporting', 'Character.AI, Google agree to settle teen chatbot harm lawsuits (Bloomberg Law)', 'Families in Florida, Texas, Colorado, and New York have agreed to negotiate settlements that would end their lawsuits, according to documents filed in their cases.', 'en', 'Bloomberg Law') },
      { add: src('https://www.rnz.co.nz/news/world/583512/google-character-ai-settle-lawsuits-over-teen-suicides-mental-health', 'press', 'supporting', 'Google, Character.AI settle lawsuits over teen suicides, mental health (RNZ)', null, 'en', 'RNZ') }],
  },
  'EN-536B05FB': {
    disp: ['applied: added as the official source (the court\'s judgment)', A, A, 'applied: "2026-08" (month only: the judgment date is not in its text)', A, A,
      'applied: the TechPolicy.Press report added (press, supporting); TechCrunch kept only as background for the August 2025 statement', 'applied: 375,000,000 (civil penalties, jury verdict of March 2026) with the currency USD'],
    set: { decided_on: '2026-08', sanction_amount: 375000000, sanction_currency: 'USD' },
    extra: { authority_name: { value: 'First Judicial District Court, Santa Fe (New Mexico)', why: 'the court named in the judges\' case reference (the field was empty and is required)' } },
    sources: [
      { add: src('https://nmcourts.gov/wp-content/uploads/2026/08/D-101-CV-2023-02838-Final-FOFCOL-and-Judgment-of-the-Court.pdf', 'court_judgment', 'official_decision', 'First Judicial District Court, Santa Fe, D-101-CV-2023-02838: findings of fact, conclusions of law, and judgment, order, and decree (August 2026)', 'FINDINGS OF FACT, CONCLUSIONS OF LAW, AND JUDGMENT, ORDER, AND DECREE', 'en', 'New Mexico Courts') },
      { add: src('https://techpolicy.press/new-mexico-court-orders-meta-to-establish-567-million-fund-to-abate-harms-to-youth', 'press', 'supporting', 'New Mexico court orders Meta to establish $567 million fund to abate harms to youth (Tech Policy Press)', 'the company says it disagrees with the ruling and intends to appeal', 'en', 'Tech Policy Press') },
      { match: 'https://techcrunch.com/2025/08/14/leaked-meta-ai-rules-show-chatbots-were-allowed-to-have-romantic-chats-with-kids/', set: { role: 'background' } }],
  },
  'EN-686C2143': {
    disp: [A, A, NO_UNKNOWN_APPEAL, A, A, A],
    set: { appeal_status: 'none_known' },
  },
  'EN-6EBBCB5B': {
    disp: ['applied: added as the official source (the court\'s own notice)', 'applied: 2023-05-10, the date of the court\'s notice (the outcome says the date as reported)', K, A, NO_UNKNOWN_APPEAL, A,
      'applied: both added as supporting sources (the claimant\'s release; the first-instance judgment)', A, 'applied: "damages" (collective moral damages, not a fine)', A],
    set: { decided_on: '2023-05-10', appeal_status: 'none_known', sanction_type: 'damages' },
    extra: { authority_name: { value: 'Tribunal de Justiça de São Paulo (8ª Câmara de Direito Público); first instance: 37ª Vara Cível de São Paulo', why: 'the courts named in the court\'s notice the judges added and in the title (the field was empty and is required)' } },
    sources: [
      { add: src('https://www.tjsp.jus.br/Noticias/Noticia?codigoNoticia=91605', 'authority_announcement', 'official_decision', 'Tribunal de Justiça de São Paulo: notice of 10 May 2023 on the appeal ruling against ViaQuatro', 'A 8ª Câmara de Direito Público do Tribunal de Justiça de São Paulo manteve a condenação da Via Quatro', 'pt', 'Tribunal de Justiça de São Paulo') },
      { add: src('https://idec.org.br/noticia/idec-vence-acao-contra-uso-de-reconhecimento-facial-e-viaquatro-e-condenada-pagar', 'ngo_report', 'supporting', 'Idec vence ação contra uso de reconhecimento facial e ViaQuatro é condenada a pagar (Idec, 12 May 2023)', 'definiu o valor de R$ 500 mil', 'pt', 'Idec') },
      { add: src('https://idec.org.br/sites/default/files/75432prot_sentenca-viaquatro.pdf', 'court_judgment', 'supporting', '37ª Vara Cível de São Paulo: first-instance judgment against ViaQuatro (copy published by Idec)', null, 'pt', 'Idec') }],
  },
  'EN-7C8FD4D9': {
    disp: ['applied: the summary (the record had none) is the fixed template plus what the Supreme Court\'s opinion says, in the judges\' words',
      'applied: no decision date; the two dates in no source the judges opened (7 Feb 2017, 14 May 2018) are taken out of the outcome',
      'applied: final status "final", appeal status "decided" and the appeal note "Appeal dismissed as moot by the Supreme Court of Arkansas on 11 April 2019 (2019 Ark. 100)"',
      'applied: described as the hours-allocation algorithm; "RUGs" is kept because the court\'s ruling names it (judge B\'s quote: "barred from using the RUGs methodology"); the ArPath label, in no source opened, is dropped',
      'applied: the judges\' sentence, without the unsourced sentence on federal Medicaid expectations',
      'applied: kept (B), without the two dates in no opened source (A)'],
    set: { final_status: 'final', appeal_status: 'decided', appeal_note: 'Appeal dismissed as moot by the Supreme Court of Arkansas on 11 April 2019 (2019 Ark. 100).',
      ai_system_name: 'Hours-allocation algorithm for attendant care (the RUGs methodology)',
      respondent_position: 'The department appealed the 2018 ruling; the appeal was dismissed as moot after a new rule was promulgated.',
      outcome: 'Temporary restraining order; ruling barring use of the RUGs methodology statewide until properly promulgated; court-ordered publication of assessment data. The department\'s appeal was dismissed as moot on 11 April 2019 after a new rule was promulgated and the injunction dissolved.' },
    append: { summary: ['According to the opinion of the Supreme Court of Arkansas, the department was permanently enjoined from using the allocation methodology unless or until it was properly promulgated; a new rule took effect on 1 October 2018, and the appeal was dismissed as moot on 11 April 2019.'] },
  },
  'EN-862C2420': {
    disp: ['applied: added as the official source', A, A, A, K,
      DATE_NOTE('the announcement of the proposed stipulated order (26 November 2024); entry by the court is not confirmed'), A],
    set: { decided_on: '2024-11-26' },
    append: { outcome: ['The date shown as decided is that of the announcement of the proposed stipulated order (26 November 2024); entry by the court is not confirmed.'] },
    sources: [{ add: src('https://www.ftc.gov/news-events/news/press-releases/2024/11/ftc-takes-action-against-evolv-technologies-deceiving-users-about-its-ai-powered-security-screening', 'authority_announcement', 'official_decision', 'FTC Takes Action Against Evolv Technologies for Deceiving Users About Its AI-Powered Security Screening (Federal Trade Commission, 26 November 2024)', 'FTC Takes Action Against Evolv Technologies', 'en', 'Federal Trade Commission') }],
  },
  'EN-8A79EEC7': {
    disp: ['applied: the address (its note "the application as filed" is in the source\'s title); added as the official source establishing the status', K,
      'already: the respondent\'s position says no public statement was found in the sources consulted', A],
    set: { official_decision_url: 'https://www.laquadrature.net/wp-content/uploads/sites/8/2024/10/LQDN_Cnaf_Memoire_Introductif_anon.pdf' },
    sources: [{ add: src('https://www.laquadrature.net/wp-content/uploads/sites/8/2024/10/LQDN_Cnaf_Memoire_Introductif_anon.pdf', 'court_filing', 'establishes_status', 'Application to the Conseil d\'État (requête introductive d\'instance) against the CNAF scoring, as filed, anonymised (copy published by La Quadrature du Net)', 'CONSEIL D’ÉTAT SECTION DU CONTENTIEUX REQUÊTE INTRODUCTIVE D’INSTANCE', 'fr', 'La Quadrature du Net') }],
  },
  'EN-8F3976F0': {
    disp: ['applied: added as the official source', A, A, A,
      'applied: the Computer Weekly article is replaced by the authority\'s announcement on the EDPB site (the address of judge A\'s fix; B\'s shorter address is the same page) and the Hellenic DPA\'s own release', A],
    extra: { authority_name: { value: 'Hellenic Data Protection Authority', why: 'the authority named in the judges\' case reference ("Hellenic DPA decision 13/2024"; the field was empty and is required)' } },
    sources: [
      { remove: 'https://www.computerweekly.com/news/366580074/Greek-government-fined-over-AI-surveillance-in-refugee-camps', why: 'replaced by the official sources (judge B)' },
      { add: src('https://www.edpb.europa.eu/news/national-news/2024/ministry-migration-and-asylum-receives-administrative-fine-and-gdpr-compliance_en', 'authority_announcement', 'official_decision', 'Ministry of Migration and Asylum receives administrative fine and GDPR compliance order (Hellenic DPA, EDPB national news)', 'imposed an administrative fine of € 175,000 on the Ministry of Migration and Asylum', 'en', 'European Data Protection Board') },
      { add: src('https://www.dpa.gr/en/enimerwtiko/press-releases/ministry-migration-and-asylum-receives-administrative-fine-and-gdpr', 'authority_announcement', 'establishes_status', 'Ministry of Migration and Asylum receives administrative fine and GDPR compliance order (Hellenic Data Protection Authority, press release)', '€ 175,000', 'en', 'Hellenic Data Protection Authority') }],
  },
  'EN-98D3A60C': {
    disp: ['applied: the address (its note "the complaint as filed" is in the source\'s title); added as the official source establishing the status', A, A, K,
      'already: the respondent\'s position says no public statement was found in the sources consulted'],
    set: { official_decision_url: 'https://noyb.eu/sites/default/files/2025-03/OpenAI_complaint_redacted.pdf' },
    sources: [{ add: src('https://noyb.eu/sites/default/files/2025-03/OpenAI_complaint_redacted.pdf', 'court_filing', 'establishes_status', 'Complaint by noyb against OpenAI to Datatilsynet, 20 March 2025 (redacted copy published by noyb)', 'violating Article 5(1)(d) GDPR. COMPLAINT', 'en', 'noyb') }],
  },
  'EN-9AADB5D8': {
    disp: [A, K, 'applied: the summary (the record had none) is the fixed template plus the two fines and the order to Alipay, in the judges\' words', A, NO_UNKNOWN_APPEAL, 'already: no appeal note is recorded', A, A],
    set: { appeal_status: 'none_known', final_status: 'unknown' },
    append: { summary: ['The commission imposed penalties of KRW 5.97 billion on Kakao Pay and KRW 2.4 billion plus an administrative fine of KRW 2.2 million on Apple, and ordered Alipay to destroy a scoring model.'] },
  },
  'EN-9D5B7186': {
    disp: ['applied: added as the official source (the tribunal\'s decision)', A, 'applied: 812.02 (the outcome text says CAD 812.02)', K, K, A],
    set: { sanction_amount: 812.02 },
    replace: [['outcome', 'CAD 812, as reported.', 'CAD 812.02 (2024 BCCRT 149).']],
    sources: [{ add: src('https://decisions.civilresolutionbc.ca/crt/crtd/en/item/525448/index.do', 'court_judgment', 'official_decision', 'Civil Resolution Tribunal (British Columbia), 2024 BCCRT 149, decision of 14 February 2024', '2024 BCCRT 149', 'en', 'Civil Resolution Tribunal') }],
  },
  'EN-9E8BE3EC': {
    disp: ['applied: the address (its note "copy of the complaint as filed" is in the source\'s title); added as the official source establishing the status', A, A, K, A],
    set: { official_decision_url: 'https://kentuckylantern.com/wp-content/uploads/2026/01/b9036e04-90df-407a-94a5-aa7c36f0c5d2.pdf' },
    sources: [{ add: src('https://kentuckylantern.com/wp-content/uploads/2026/01/b9036e04-90df-407a-94a5-aa7c36f0c5d2.pdf', 'court_filing', 'establishes_status', 'Complaint, Commonwealth of Kentucky v. Character Technologies, Inc., Franklin Circuit Court No. 26-CI-00029, filed 8 January 2026 (copy published by the Kentucky Lantern)', 'Filed 26-CI-00029 01/08/2026', 'en', 'Kentucky Lantern') }],
  },
  'EN-A840D0B3': {
    disp: ['applied: 50,000 (the amount to be paid); the USD 18 million judgment, largely suspended, stays in the outcome text and is not shown as paid',
      'applied: the outcome now says the order is proposed (Commission vote 2-0) and its entry by the court is not confirmed; the ban and both figures stay in the text', K],
    set: { sanction_amount: 50000, outcome: 'Proposed stipulated order (Commission vote 2-0); court entry not confirmed: ban on selling or marketing business opportunities; monetary judgment of USD 18 million, largely suspended; USD 50,000 to be paid for consumer relief.' },
  },
  'EN-AC5B22B5': {
    disp: ['applied: added as the official source', A, K, A, K, A, A],
    sources: [{ add: src('https://www.ftc.gov/news-events/news/press-releases/2025/02/ftc-finalizes-order-donotpay-prohibits-deceptive-ai-lawyer-claims-imposes-monetary-relief-requires', 'authority_announcement', 'official_decision', 'FTC Finalizes Order with DoNotPay That Prohibits Deceptive "AI Lawyer" Claims, Imposes Monetary Relief, and Requires Notice to Past Subscribers (Federal Trade Commission, February 2025)', 'requires DoNotPay to pay $193,000 in monetary relief.', 'en', 'Federal Trade Commission') }],
  },
  'EN-AD1226C9': {
    disp: ['applied: the outcome now says the order is proposed (vote 3-0) and its entry by the court is not confirmed; the ban, the partly suspended USD 25 million judgment and the turnover stay in the text',
      'applied: no amount (the USD 25 million judgment is partly suspended and is not shown as paid); the figure stays in the outcome text', K],
    set: { sanction_amount: null, sanction_currency: null,
      outcome: 'Proposed stipulated order (Commission vote 3-0); court entry not confirmed: ban on selling business opportunities; total monetary judgment of USD 25 million, partly suspended for inability to pay; assets to be turned over.' },
  },
  'EN-B3DDDA89': {
    disp: ['applied: 2026-04-30, the date of the AGCM\'s announcement (the summary says the authority announced the closure on that date)', K, K],
    set: { decided_on: '2026-04-30' },
  },
  'EN-B45465C4': { disp: [A, A, A, K] },
  'EN-B4B776FC': {
    disp: ['applied: added as the official source (the court\'s order with the settlement agreement)', A, A, K, K,
      'applied: the outcome is attributed to the settlement agreement filed with the court\'s order and, as summarised, to the plaintiff\'s counsel (the ACLU)',
      A],
    replace: [['outcome', 'Settlement: ', 'Settlement (terms as set out in the settlement agreement filed with the court\'s order, and as summarised by the plaintiff\'s counsel, the ACLU): ']],
    sources: [
      { remove: 'https://assets.aclu.org/live/uploads/2024/06/williams_settlement_one-pager_june_24-1.pdf', why: 'its web address carries the plaintiff\'s surname (a private individual whose name the judges removed); the court\'s order, from the same publisher, takes its place as the source establishing the status' },
      { add: src('https://assets.aclu.org/live/uploads/2024/06/Final-Order-of-Dismissal-and-Settlement-Agreement.pdf', 'court_judgment', 'official_decision', 'Final Order of Dismissal and Settlement Agreement, E.D. Mich. No. 2:21-cv-10827, 28 June 2024 (copy published by the ACLU)', 'The Court hereby retains jurisdiction to enforce the Settlement Agreement for four years', 'en', 'ACLU') }],
  },
  'EN-B888E5BC': {
    disp: [A, K, K, A, 'applied: added as a supporting source (a law firm\'s report on the settlement)'],
    sources: [{ add: src('https://www.consumerfinancemonitor.com/2025/07/18/massachusetts-ag-reaches-settlement-with-student-loan-company-earnest-operations-llc/', 'other', 'supporting', 'Massachusetts AG reaches settlement with student loan company Earnest Operations LLC (Consumer Finance Monitor, 18 July 2025)', 'Earnest denied the allegations made by the AG and also denied that it had violated state or federal law.', 'en', 'Consumer Finance Monitor') }],
  },
  'EN-C12D221A': {
    disp: ['applied: added as the official source (the commission\'s press release)', A,
      'applied: sanction type "other" (Other sanction or measure; the vocabulary has no code for a recommendation or guidance), with the judges\' words in the remedy: a recommendation under Art. 42(1) and guidance under Art. 41, no fine', A],
    set: { sanction_type: 'other', remedy: 'Recommendation under Article 42(1) and guidance under Article 41 of the Act on the Protection of Personal Information; no fine.' },
    sources: [{ add: src('https://www.ppc.go.jp/news/press/2019/20190826', 'authority_announcement', 'official_decision', 'Personal Information Protection Commission: press release of 26 August 2019 (recommendation and guidance to Recruit Career Co., Ltd.)', '個人情報保護法第42条第1項に基づき勧告及び法第41条に基づき指導を行いました', 'ja', 'Personal Information Protection Commission (Japan)') }],
  },
  'EN-C2503472': {
    disp: ['applied: the first-instance judgment in the repository of the Ministerio Público de la Defensa, added as the official source', A,
      'applied: the Diario Judicial report (press, supporting) and the appeal ruling (court judgment, supporting; opened by the tie-breaker)', A, A,
      'already: the same two sources as the fix above'],
    sources: [
      { add: src('https://repositorio.mpd.gov.ar/jspui/bitstream/123456789/4658/1/O.D.I.A.%20Y%20OTROS%20CONTRA%20GCBA%20SOBRE%20AMPARO%20-OTROS.%207.9.2022.pdf', 'court_judgment', 'official_decision', 'O.D.I.A. y otros c/ GCBA s/ amparo: first-instance judgment of 7 September 2022 (copy in the repository of the Ministerio Público de la Defensa)', 'RESUELVO: 1) Hacer lugar a la acción de amparo declarando la inconstitucionalidad del artículo 1 de la Resolución 398/19', 'es', 'Ministerio Público de la Defensa') },
      { add: src('https://repositorio.mpd.gov.ar/jspui/bitstream/123456789/4656/1/C%c3%a1mara%20de%20Apelaciones%20Contenciosa.%20Sala%20I.%20abril%202023.pdf', 'court_judgment', 'supporting', 'Cámara de Apelaciones en lo Contencioso Administrativo, Sala I: ruling on the City\'s appeal, April 2023 (copy in the repository of the Ministerio Público de la Defensa)', 'Desestimar la apelación deducida por el GCBA', 'es', 'Ministerio Público de la Defensa') },
      { add: src('https://www.diariojudicial.com/nota/94902', 'press', 'supporting', 'Diario Judicial: appeal ruling on the facial recognition system of the City of Buenos Aires', 'las investigaciones y pruebas necesarias sobre el software que utiliza el SRFP', 'es', 'Diario Judicial') }],
  },
  'EN-C542FEB7': {
    disp: ['applied: the outcome now says the order is proposed (vote 3-0) and its entry by the court is not confirmed; the ban, the partly suspended USD 15.7 million judgment and the turnover stay in the text',
      'applied: no amount (the USD 15.7 million judgment is partly suspended and is not shown as paid); the figure stays in the outcome text', K],
    set: { sanction_amount: null, sanction_currency: null,
      outcome: 'Proposed stipulated order (Commission vote 3-0); court entry not confirmed: permanent ban on selling business opportunities; total monetary judgment of USD 15.7 million, partly suspended for inability to pay; financial accounts and real-estate sale proceeds turned over.' },
  },
  'EN-C64AE752': {
    disp: ['applied: 2026-05-20, the date the tie-breaker kept (the release as opened shows 20/05/2026)', A, A, 'applied through the rule: the main date follows the decision date, now 2026-05-20',
      'applied: added as a supporting press source (a distributed copy of the release)'],
    set: { decided_on: '2026-05-20' },
    sources: [{ add: src('https://newshub.medianet.com.au/2026/05/esafety-takes-action-against-another-major-nudify-service-for-failing-to-protect-australian-children/154158/', 'press', 'supporting', 'eSafety takes action against another major nudify service for failing to protect Australian children (distributed copy of the release, Medianet)', 'This is the first enforcement action taken by eSafety under the ARM Codes for systemic non-compliance', 'en', 'Medianet') }],
  },
  'EN-C8546642': { disp: [K, K, A, K, K] },
  'EN-C9D00E95': {
    disp: ['applied: the coalition\'s notice (already a cited source) is the official decision address', A, A, K,
      'applied: the two counts kept apart (40 attorneys general on the notice, as Minnesota counts them; at least 42 states and the District of Columbia objecting to a separate sale, as Oregon says)', K, A],
    replace: [['summary', 'and an Oregon-led coalition later objected to a proposed asset sale that would include user chats.', 'and, according to Oregon\'s release of 23 November 2026, at least 42 states and the District of Columbia objected to a separate proposed sale, which would include user chats.']],
  },
  'EN-CC43640F': {
    disp: ['applied: added as the official source', A,
      'applied: the outcome now says the order is proposed (vote 3-0), subject to approval by the bankruptcy court and the district court, and its entry is not confirmed; the five-year ban stays in the text', A, K,
      DATE_NOTE('the announcement of the proposed stipulated order (19 December 2023)'), A, A],
    set: { decided_on: '2023-12-19', outcome: 'Proposed order (Commission vote 3-0), subject to approval by the bankruptcy court and the district court; entry not confirmed: Rite Aid banned from using facial recognition technology for surveillance purposes for five years. The date shown as decided is that of the announcement of the proposed order (19 December 2023).' },
    sources: [{ add: src('https://www.ftc.gov/news-events/news/press-releases/2023/12/rite-aid-banned-using-ai-facial-recognition-after-ftc-says-retailer-deployed-technology-without', 'authority_announcement', 'official_decision', 'Rite Aid Banned from Using AI Facial Recognition After FTC Says Retailer Deployed Technology without Reasonable Safeguards (Federal Trade Commission, 19 December 2023)', 'Rite Aid will be prohibited from using facial recognition technology for surveillance purposes for five years', 'en', 'Federal Trade Commission') }],
  },
  'EN-CE913CA4': {
    disp: ['already: the summary says it is a formal warning for breach of an industry standard under the Online Safety Act', A,
      'applied: "2025-09" (month only; the release the judges opened gives the month)', 'applied: added as a supporting press source'],
    set: { decided_on: '2025-09' },
    sources: [{ add: src('https://www.aljazeera.com/news/2025/11/27/australia-clamps-downs-on-nudify-sites-used-for-ai-generated-child-abuse', 'press', 'supporting', 'Australia clamps down on nudify sites used for AI-generated child abuse (Al Jazeera, 27 November 2025)', 'The three “nudify” sites withdrew from Australia following an official warning', 'en', 'Al Jazeera') }],
  },
  'EN-CF0FA2C0': {
    disp: ['applied: added as the official source establishing the status (the complaint, RECAP copy)', A, K, 'already: the respondent\'s position says no public statement by Google was found in the sources consulted', K],
    sources: [{ add: src('https://storage.courtlistener.com/recap/gov.uscourts.mnd.225722/gov.uscourts.mnd.225722.1.1.pdf', 'court_filing', 'establishes_status', 'Complaint, LTL LED, LLC d/b/a Wolf River Electric v. Google LLC (Ramsey County District Court; removed to D. Minn., No. 0:25-cv-02394) (RECAP copy)', 'LTL LED, LLC, D/B/A Wolf River Electric', 'en', 'CourtListener (RECAP)') }],
  },
  'EN-CF13833F': {
    disp: [K, A, MAIN_DATE, K],
    append: { summary: ['The resolution is undated (issued after 23 June 2025); the agency published its summary on 25 November 2025.'] },
  },
  'EN-D8718648': {
    disp: [A, A, 'already: the summary says it is a preventive measure and that no final finding or sanction is reported', K, NOT_FINAL_RULE, 'applied: the ANPD\'s own release (already a cited source) is the official decision address'],
  },
  'EN-DD29030F': {
    disp: ['not applied as the official decision: the Court\'s press release is not the decision; the judgment itself (EUR-Lex), already the official decision address, stays, and the press release is added as a source (judge B\'s fix)', A,
      'applied: the summary (the record had none) is the fixed template plus the Court\'s condition, in the judges\' words', 'applied: the Court\'s press release No 186/23 added (authority announcement, supporting)', A],
    append: { summary: ['The Court held that establishing a score is an automated individual decision under the GDPR where a third party to which the score is transmitted draws strongly on it.'] },
    sources: [{ add: src('https://curia.europa.eu/jcms/upload/docs/application/pdf/2023-12/cp230186en.pdf', 'authority_announcement', 'supporting', 'Court of Justice of the European Union, press release No 186/23 of 7 December 2023 (Case C-634/21, SCHUFA Holding)', 'As regards ‘scoring’, the Court holds that it must be regarded as an ‘automated individual decision’ prohibited in principle by the GDPR, in so far as SCHUFA’s clients, such as banks, attribute to it a determining role in the granting of credit.', 'en', 'Court of Justice of the European Union') }],
  },
  'EN-E1726922': { disp: [A, 'already: the finding is "no_violation" (No violation found or claim rejected), the code for the judges\' words', K] },
  'EN-EF7D9E90': {
    disp: [DATE_NOTE('the DPC\'s announcement (12 June 2025)'), K, A, NOT_FINAL_RULE, 'applied: both added as supporting press sources', A],
    set: { decided_on: '2025-06-12' },
    append: { outcome: ['The date shown as decided is that of the DPC\'s announcement (12 June 2025).'] },
    sources: [
      { add: src('https://www.irishlegal.com/articles/department-of-social-protection-to-defend-biometric-data-processing-in-court', 'press', 'supporting', 'Department of Social Protection to defend biometric data processing in court (Irish Legal News, 9 July 2025)', 'The Department believes that its processing of biometric data is compliant with data protection law.', 'en', 'Irish Legal News') },
      { add: src('https://www.thejournal.ie/government-to-make-public-services-card-a-form-of-identity-7012903-Apr2026/', 'press', 'supporting', 'Government to make Public Services Card a form of identity (TheJournal.ie, April 2026)', 'a stay on the implementation of the DPC’s June 2025 Decision, including the order to cease processing, was granted pending the determination of the High Court of the appeal proceedings', 'en', 'TheJournal.ie') }],
  },
  'EN-F4A10A71': {
    disp: ['applied: added as the official source (Légifrance)', A, A, A,
      'applied in wording, not as a code: the record keeps "Decision or judgment" (the authority decided to give formal notice) and the outcome says a formal notice is not a sanction; no later closure is sourced, so none is added',
      'applied: finding "violation" (a breach found in a formal notice; no sanction, as the outcome says)'],
    set: { finding: 'violation' },
    append: { outcome: ['A formal notice is not a sanction.'] },
    sources: [{ add: src('https://www.legifrance.gouv.fr/cnil/id/CNILTEXT000035647959', 'official_decision', 'official_decision', 'CNIL, décision n° MED-2017-053 du 30 août 2017 mettant en demeure le ministère de l\'Enseignement supérieur, de la Recherche et de l\'Innovation (Légifrance)', 'Décision n° MED-2017-053 du 30 août 2017', 'fr', 'Légifrance') }],
  },
  'EN-F9EF1BED': {
    disp: [K, 'applied: 2025-05-20 (the payment, after which the proceedings ended) as the decision and main date; the summary says the resolution states no decision date',
      'already: the summary says the proposed EUR 160,000 was reduced to EUR 96,000 on acknowledgement and voluntary payment'],
    set: { decided_on: '2025-05-20' },
    append: { summary: ['The resolution states no decision date; the date shown is that of the payment (20 May 2025), after which the proceedings ended.'] },
  },
};

const canon = (v: unknown) => JSON.stringify(v ?? null);
const isEmpty = (v: unknown) => v == null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length);

export interface FixOutcome { field: string; from: string; disposition: string }
export interface Outcome { id: string; line: number; decision: string; before: string; after: string; changed: string[]; fixes: FixOutcome[]; extra?: Record<string, string>; names_removed?: string[]; refused?: string; note?: string }

/** The patch of a publish decision (fields, sources) with the disposition of each fix. Throws on a fix without one. */
function buildPatch(d: Decision, cur: FullRecord) {
  const D = def();
  const plan = PLANS[d.id];
  if (!plan) throw new Error(`${d.id}: no plan`);
  if (plan.disp.length !== d.fixes.length) throw new Error(`${d.id}: ${d.fixes.length} fixes, ${plan.disp.length} dispositions`);
  const fieldOf = (n: string) => D.fields.find((f) => f.name === n);
  const fields: Record<string, unknown> = {};
  const fixes: FixOutcome[] = d.fixes.map((f, i) => {
    const p = plan.disp[i]!;
    const out = (disposition: string) => ({ field: f.field, from: f.from ?? 'judges', disposition });
    if (p === A || p === K) {
      const fd = fieldOf(f.field);
      if (!fd) throw new Error(`${d.id}: "${f.field}" is not a field (fix ${i})`);
      if (p === K && f.value === 'keep') {
        if (isEmpty(cur[f.field])) throw new Error(`${d.id}: ${f.field} "keep" but the record has no value`);
        return out('already: kept as the judges said ("keep")');
      }
      const v = cleanValue(fd, f.value);
      if (p === K) {
        if (canon(v) !== canon(cur[f.field] ?? null)) throw new Error(`${d.id}: ${f.field} marked "already" but the record holds ${canon(cur[f.field])}, the judges ${canon(v)}`);
        return out('already: the record holds this value');
      }
      if (plan.set && f.field in plan.set) throw new Error(`${d.id}: ${f.field} both written as it stands and planned`);
      fields[f.field] = v;
      return out(`applied: ${f.field} written`);
    }
    if (!/^(applied|already|not applied|noted)/.test(p)) throw new Error(`${d.id}: disposition "${p.slice(0, 40)}" has no kind`);
    return out(p);
  });
  // the official decision address the judges give (a custom disposition explains how it is cited) is written as it stands
  d.fixes.forEach((f, i) => { if (f.field === 'official_decision_url' && plan.disp[i]!.startsWith('applied') && !(plan.set && 'official_decision_url' in plan.set)) fields.official_decision_url = cleanValue(fieldOf(f.field)!, f.value); });
  for (const [k, v] of Object.entries(plan.set ?? {})) { const fd = fieldOf(k); if (!fd) throw new Error(`${d.id}: ${k} is not a field`); fields[k] = cleanValue(fd, v); }
  const extra: Record<string, string> = {};
  for (const [k, e] of Object.entries(plan.extra ?? {})) {
    if (!isEmpty(cur[k])) throw new Error(`${d.id}: ${k} is not empty; an extra value would overwrite it`);
    fields[k] = cleanValue(fieldOf(k)!, e.value); extra[k] = `${String(e.value)} (${e.why})`;
  }
  // a fix disposed of as "applied" on a field must change that field (or say why not): no silent loss
  d.fixes.forEach((f, i) => {
    const p = plan.disp[i]!;
    if (p === A || p === K || !p.startsWith('applied') || !fieldOf(f.field) || f.field in fields || f.field === 'date_key' || /no decision date|^applied in wording/.test(p)) return;
    if ((plan.replace ?? []).some(([x]) => x === f.field) || plan.append?.[f.field]?.length) return;
    throw new Error(`${d.id}: fix ${i} (${f.field}) is "applied" but the plan writes nothing to it`);
  });
  for (const [field, oldT, newT] of plan.replace ?? []) {
    let t = String(fields[field] ?? cur[field] ?? '');
    if (t.includes(newT)) continue;
    if (t.split(oldT).length !== 2) throw new Error(`${d.id}: the text to replace in ${field} was not found exactly once: ${oldT}`);
    fields[field] = t.replace(oldT, newT);
  }
  for (const [field, list] of Object.entries(plan.append ?? {})) {
    if (field === 'summary') continue;   // after the summary is settled below
    let t = String(fields[field] ?? cur[field] ?? '').trim();
    for (const s of list) if (!t.includes(s)) t = t ? `${t} ${s}` : s;
    fields[field] = t;
  }
  // sources
  let sources: ObsSource[] | null = null;
  const removed: string[] = [];
  if (plan.sources?.length) {
    sources = cur.sources.map((s) => ({ ...s }));
    for (const e of plan.sources) {
      if ('add' in e) { if (!sources.some((s) => s.url === e.add.url)) sources.push({ ...e.add, position: sources.length }); continue; }
      if ('remove' in e) { const n = sources.length; sources = sources.filter((s) => s.url !== e.remove); if (sources.length !== n) removed.push(`${e.remove} (${e.why})`); continue; }
      const i = sources.findIndex((s) => s.url === e.match);
      if (i < 0) throw new Error(`${d.id}: source ${e.match} not found`);
      sources[i] = { ...sources[i]!, ...e.set };
    }
    sources = sources.map((s, i) => ({ ...s, position: i }));
    if (canon(sources) === canon(cur.sources)) sources = null;
  }
  // the official decision address must be one of the record's sources (the judges opened it)
  const odu = (fields.official_decision_url ?? cur.official_decision_url) as string | null;
  const srcList = sources ?? cur.sources;
  if ('official_decision_url' in fields && odu && !srcList.some((s) => s.url === odu)) throw new Error(`${d.id}: the official decision address is not among the sources`);
  // the summary: a record without one, or with only the fixed template, gets the template of its corrected fields; the
  // judges' sentences follow it
  const patched = { ...cur, ...fields, sources: srcList } as FullRecord;
  if (D.normalise) Object.assign(patched, D.normalise(patched));
  const curTemplate = !isEmpty(cur.summary) && (String(cur.method_note ?? '').includes(TEMPLATE_MARK) || cur.summary === templateSummary(D, cur));
  let summary = String(fields.summary ?? cur.summary ?? '').trim();
  let templated = false;
  if (isEmpty(cur.summary) || curTemplate) {
    const t = templateSummary(D, patched);
    if (!t) throw new Error(`${d.id}: no template summary`);
    summary = t; templated = true;
  }
  for (const s of plan.append?.summary ?? []) if (!summary.includes(s)) summary = `${summary} ${s}`;
  if (summary !== String(cur.summary ?? '').trim()) fields.summary = summary;
  if (templated) {
    const mark = `${TEMPLATE_MARK} (api/src/modules/observatory/template-summary.ts)${plan.append?.summary?.length ? `; the sentence after the template is the independent judges' correction (owner decision 17; ${REL} line ${d.line})` : ''}; written 8 Dec 2026.`;
    if (!String(cur.method_note ?? '').includes(mark)) fields.method_note = [cur.method_note, mark].filter(Boolean).join('\n');
  }
  return { plan, fields, sources, fixes, extra, removed };
}

async function applyOne(db: Db, d: Decision, dry: boolean): Promise<Outcome> {
  const D = def();
  const cur = await loadRecord(db, D, d.id);
  if (!cur) throw new Error(`${d.id}: not in the database`);
  const before = cur.state as string;
  const prov = provenanceOf(d);
  const names = d.redact_names ?? [];
  const holds = (await db.query<{ id: number; state: string }>(`SELECT id::int AS id, state FROM pub_holds WHERE subject_type = 'obs_records' AND subject_id = $1 ORDER BY id`, [d.id])).rows;
  const by = { name: ACTOR, staffId: null };
  const base: Outcome = { id: d.id, line: d.line, decision: d.decision, before, after: before, changed: [], fixes: [] };
  const reason = redact(d.reason, names);

  if (d.decision === 'reject') {
    if (before === 'published') throw new Error(`${d.id}: published; a reject would need an unpublish with a reason`);
    if (before === 'rejected' || before === 'unpublished') return { ...base, note: 'already decided' };
    // names out of the record (fields, sources, claims), and the judges' proposed fixes kept in the notes (not applied)
    const fields: Record<string, unknown> = {};
    for (const f of D.fields) { const v = cur[f.name]; if (v == null) continue; const r = redactAny(v, names); if (canon(r) !== canon(v)) fields[f.name] = r; }
    const hit = Object.keys(fields);
    let sources: ObsSource[] | null = cur.sources.map((s) => ({ ...s, title: s.title == null ? s.title : redact(s.title, names), quote: s.quote == null ? s.quote : redact(s.quote, names), supports: s.supports == null ? s.supports : redact(s.supports, names) }));
    if (canon(sources) === canon(cur.sources)) sources = null; else hit.push('sources');
    let claims: ObsClaim[] | null = cur.claims.map((c) => ({ ...c, quote: c.quote == null ? c.quote : redact(c.quote, names), statement: c.statement == null ? c.statement : redact(c.statement, names) }));
    if (canon(claims) === canon(cur.claims)) claims = null; else hit.push('claims');
    const urlNames = cur.sources.filter((s) => urlHasName(s.url, names)).map((s) => s.url);
    const kept = d.fixes.length ? `Fixes proposed by the independent judges, kept so that the record can be re-admitted once its official document is opened (not applied; the record is not published; ${prov}): ${d.fixes.map((f) => `${f.field} = ${redact(typeof f.value === 'string' ? f.value : JSON.stringify(f.value), names)}`).join('; ')}.` : null;
    const settle = `Rejected by the independent judges (${prov}): not published, kept. ${reason}`.slice(0, 3000);
    const notes = [kept, settle].filter((n): n is string => !!n && !String(cur.editor_notes ?? '').includes(n.slice(0, 200)));
    if (notes.length) fields.editor_notes = [cur.editor_notes, ...notes].filter(Boolean).join('\n\n');
    const out = { ...base, after: 'rejected', changed: hit, fixes: d.fixes.map((f) => ({ field: f.field, from: f.from ?? 'judges', disposition: 'noted: kept in the editor notes for re-admission (the record is rejected)' })),
      ...(hit.length ? { names_removed: hit } : {}), note: reason.slice(0, 300) + (urlNames.length ? ` [a source address carries a name: ${urlNames.length}; the record is not public]` : '') };
    if (dry) return out;
    if (Object.keys(fields).length || sources || claims) {
      await applyCheckCorrections(db, D, d.id, { fields, ...(sources ? { sources } : {}), ...(claims ? { claims } : {}) }, ACTOR,
        `Decision of the independent judges recorded before the rejection (${prov}).${hit.length ? ` Names of private individuals removed: ${hit.join(', ')}.` : ''}${kept ? ' Their proposed fixes are kept in the editor notes (not applied).' : ''}`);
    }
    const after = (await rejectByDecision(db, D, d.id, { by: ACTOR, reason: `Rejected by the independent judges (owner decision 17 of 8 Dec 2026; not published, kept): ${reason}`, reference: prov })).state;
    await audit({ db }, STAFF, 'rejected a candidate of the Enforcement & Litigation tracker (independent judges, owner decision 17; kept, not deleted)', d.id, { reason: reason.slice(0, 1500), line: d.line, basis: d.basis });
    for (const h of holds) if (h.state !== 'rejected') await decideHold(db, h.id, 'rejected', by, `Rejected by the independent judges (${prov}).`);
    return { ...out, after };
  }

  if (before === 'published') return { ...base, note: 'already published' };
  if (before !== 'candidate' && before !== 'in_review') throw new Error(`${d.id}: state ${before}`);
  const { plan, fields, sources: srcPatch, fixes, extra, removed } = buildPatch(d, cur);
  let sources = srcPatch;
  // names of private individuals: out of every field and source of the patched record
  const namesRemoved: string[] = [];
  if (names.length) {
    for (const f of def().fields) {
      const v = f.name in fields ? fields[f.name] : cur[f.name];
      if (v == null) continue;
      const r = redactAny(v, names);
      if (canon(r) !== canon(v)) { fields[f.name] = r; namesRemoved.push(f.name); }
    }
    const list = (sources ?? cur.sources).map((s) => ({ ...s, title: s.title == null ? s.title : redact(s.title, names), quote: s.quote == null ? s.quote : redact(s.quote, names), supports: s.supports == null ? s.supports : redact(s.supports, names) }));
    if (canon(list) !== canon(sources ?? cur.sources)) { sources = list; namesRemoved.push('sources'); }
    const odu = String(fields.official_decision_url ?? cur.official_decision_url ?? '');
    const inUrl = [...(sources ?? cur.sources).map((s) => s.url), odu].filter((u) => u && urlHasName(u, names));
    if (inUrl.length && !plan.refuse) throw new Error(`${d.id}: a web address carries a name to remove (${inUrl.length}) and the plan does not deal with it`);
  }
  if (removed.length) fields.editor_notes = String(fields.editor_notes ?? cur.editor_notes ?? '');
  for (const k of Object.keys(fields)) if (k !== 'editor_notes' && canon(fields[k]) === canon(cur[k] ?? (Array.isArray(fields[k]) ? [] : null))) delete fields[k];

  // would a rule refuse the publish? (the same checks publishByOwnerDecision makes; nothing is forced through)
  const patched = { ...cur, ...fields, sources: sources ?? cur.sources } as FullRecord;
  if (def().normalise) Object.assign(patched, def().normalise!(patched));
  const { blocking } = relaxedChecklist(def(), patched, DECISION_RELAXED_REQUIRED[def().dataset] ?? [], DECISION_RELAXED_ITEMS[def().dataset] ?? []);
  const gate = await gateVerdict(db, def().dataset, d.id);
  const refusals = [
    ...(plan.refuse ? [plan.refuse] : []),
    ...(blocking.length ? [`Not published: the record's checklist refuses it (${blocking.map((x) => x.text).join(' | ')}).`] : []),
    ...(gate ? [`Not published: the monthly run-stamp gate refuses it (${'run' in gate ? `waits for the owner's approval of monthly update #${gate.run}` : 'collected outside a monthly update, no run stamp'}).`] : []),
  ];
  const refused = refusals.length ? refusals.join(' ') : null;
  const settle = refused
    ? `Decided by the independent judges (${prov}): publish, with the fixes applied. ${refused}`
    : `Decided by the independent judges (${prov}): published; not yet reviewed by a person.`;
  const notes = [...removed.map((r) => `Source no longer cited (decision 17 fixes): ${redact(r.replace(/https?:\/\/\S+/, (u) => (urlHasName(u, names) ? '[address with a private individual\'s name]' : u)), names)}`), settle]
    .filter((n) => !String(cur.editor_notes ?? '').includes(n));
  if (notes.length) fields.editor_notes = [cur.editor_notes, ...notes].filter(Boolean).join('\n\n'); else delete fields.editor_notes;
  const changed = [...Object.keys(fields).filter((k) => k !== 'editor_notes' && k !== 'method_note'), ...(sources ? ['sources'] : [])];
  const out: Outcome = { ...base, changed, fixes, ...(Object.keys(extra).length ? { extra } : {}), ...(namesRemoved.length ? { names_removed: namesRemoved } : {}), ...(refused ? { refused } : {}) };
  if (dry) return { ...out, after: refused ? before : 'published' };

  const note = `Fixes of the independent judges applied (${prov}). ${changed.length ? `Changed: ${changed.join(', ')}.` : 'No field changed.'}${Object.keys(extra).length ? ` Completed from the judges' fixes: ${Object.keys(extra).join(', ')}.` : ''}${namesRemoved.length ? ` Names of private individuals removed: ${namesRemoved.join(', ')}.` : ''} ${fixes.map((f) => `${f.field} [${f.from}]: ${f.disposition}`).join('; ')}`.slice(0, 3900);
  if (Object.keys(fields).length || sources) await applyCheckCorrections(db, def(), d.id, { fields, ...(sources ? { sources } : {}) }, ACTOR, redact(note, names));
  if (refused) {
    for (const h of holds) if (h.state === 'held') await decideHold(db, h.id, 'held', by, `Decided publish by the independent judges (${prov}); ${refused}`.slice(0, 1500));
    await audit({ db }, STAFF, 'applied the fixes of the independent judges to a candidate of the Enforcement & Litigation tracker (decision publish; not published: refused by a rule)', d.id, { fields: changed, line: d.line, basis: d.basis, refused });
    return { ...out, after: before };
  }
  try {
    await publishByOwnerDecision(db, def(), d.id, { approver: APPROVER, publisher: PUBLISHER, checkedOn: TODAY,
      relaxRequired: DECISION_RELAXED_REQUIRED[def().dataset] ?? [], relaxItems: DECISION_RELAXED_ITEMS[def().dataset] ?? [],
      reference: `docs/prompts/OWNER-DECISIONS-2026-12-08.md, owner decision 17; ${REL} line ${d.line} (judges A and B, tie-breaker)`,
      note: `Published under owner decision 17 (no human review queue) after the decision of the independent judges: not yet reviewed by a person. ${prov}.` });
  } catch (e) {
    if (!(e instanceof ObservatoryError)) throw e;
    // a rule the simulation did not foresee: the record stays a candidate, with the reason
    const why = `Not published: ${e.code} ${JSON.stringify((e.extra as any)?.open ?? e.extra ?? '')}`.slice(0, 1000);
    await applyCheckCorrections(db, def(), d.id, { fields: { editor_notes: [ (await loadRecord(db, def(), d.id))!.editor_notes, `Decided publish by the independent judges (${prov}). ${why}` ].filter(Boolean).join('\n\n') } }, ACTOR, why);
    for (const h of holds) if (h.state === 'held') await decideHold(db, h.id, 'held', by, `Decided publish by the independent judges (${prov}); ${why}`);
    return { ...out, after: before, refused: why };
  }
  for (const h of holds) if (h.state !== 'published') await decideHold(db, h.id, 'published', by, `Published under owner decision 17 (${prov}); not yet reviewed by a person.`);
  await audit({ db }, STAFF, 'published a candidate of the Enforcement & Litigation tracker (independent judges, owner decision 17; not yet reviewed by a person)', d.id, { fields: changed, line: d.line, basis: d.basis });
  return { ...out, after: 'published' };
}

/** No private individual's name anywhere in a record of the file (fields, sources, claims, notes, addresses). */
async function checkNames(db: Db, finals: Decision[]) {
  const hits: string[] = [];
  for (const d of finals.filter((x) => x.redact_names?.length)) {
    const r = (await loadRecord(db, def(), d.id))!;
    const { search_text: _s, ...rest } = r as FullRecord & { search_text?: string };
    const where = namesIn(rest as FullRecord, d.redact_names);
    // a rejected record may keep a source whose address carries a name (it is never shown): reported, not an error
    const shown = r.state === 'published' ? where : where.filter((w) => !w.endsWith('name in the address'));
    if (shown.length) hits.push(`${d.id} (${r.state}): ${shown.join('; ')}`);
  }
  return hits;
}

export async function applyEnforcementAdjudication(db: Db, o: { log?: (s: string) => void; dry?: boolean } = {}) {
  const log = o.log ?? (() => {});
  const finals = readFinal();
  if (finals.length !== 76 || new Set(finals.map((x) => x.id)).size !== 76) throw new Error(`expected 76 unique decisions, found ${finals.length}`);
  if (finals.filter((x) => x.decision === 'publish').length !== 49) throw new Error('expected 49 publish decisions');
  for (const id of Object.keys(PLANS)) if (!finals.some((x) => x.id === id && x.decision === 'publish')) throw new Error(`${id}: a plan for a record that is not a publish decision`);
  const out: Outcome[] = [];
  for (const d of finals) {
    const r = await applyOne(db, d, !!o.dry);
    out.push(r);
    log(`${d.id}: ${d.decision} ${r.before} → ${r.after}${r.changed.length ? ` (${r.changed.join(', ')})` : ''}${r.names_removed?.length ? ` [names removed: ${r.names_removed.join(', ')}]` : ''}${r.refused ? ` REFUSED: ${r.refused.slice(0, 300)}` : ''}`);
  }
  if (!o.dry) {
    const names = await checkNames(db, finals);
    if (names.length) throw new Error(`private names found: ${names.join(' || ')}`);
  }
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
      enforcement: await one(`SELECT state, count(*)::int AS n FROM obs_records WHERE dataset = 'enforcement' GROUP BY 1 ORDER BY 1`),
      holds: await one(`SELECT state, count(*)::int AS n FROM pub_holds WHERE subject_type = 'obs_records' AND subject_id = ANY($1::text[]) GROUP BY 1 ORDER BY 1`, [ids]),
      open_review_tasks: await one(`SELECT queue, count(*)::int AS n FROM rev_tasks WHERE subject_id = ANY($1::text[]) AND state <> 'resolved' GROUP BY 1`, [ids]),
    });
    const before = await countsOf();
    const out = await applyEnforcementAdjudication(db, { log: (s) => console.log(s), dry });
    const after: Record<string, unknown> = {};
    if (!dry) {
      const step = async (name: string, f: () => Promise<unknown>) => { try { after[name] = await f(); } catch (e) { after[name] = { error: (e as Error).message.slice(0, 300) }; } };
      await step('review_tasks', async () => { const { syncReview } = await import('../src/modules/review/sync.js'); await syncReview(db, 'adjudication-apply'); return { ok: true }; });
      await step('search', async () => { const { runSearchSync } = await import('../src/jobs/search-sync.js'); await runSearchSync(db, 'adjudication-apply'); return { ok: true }; });
    }
    const counts = await countsOf();
    const report = { date: TODAY, dry, actor: ACTOR, publisher: PUBLISHER, input: REL, counts_before: before, counts, after,
      totals: { publish: out.filter((x) => x.decision === 'publish').length, reject: out.filter((x) => x.decision === 'reject').length,
        published_now: out.filter((x) => x.decision === 'publish' && x.after === 'published').length,
        rejected_now: out.filter((x) => x.decision === 'reject' && x.after === 'rejected').length,
        refused_by_rule: out.filter((x) => x.refused).map((x) => ({ id: x.id, why: x.refused })),
        fixes: out.reduce((n, x) => n + x.fixes.length, 0),
        by_disposition: out.flatMap((x) => x.fixes).reduce((m: Record<string, number>, f) => { const k = f.disposition.split(':')[0]!; m[k] = (m[k] ?? 0) + 1; return m; }, {}),
        fields_completed: out.filter((x) => x.extra).map((x) => ({ id: x.id, ...x.extra })),
        records_with_names_removed: out.filter((x) => x.names_removed?.length).map((x) => x.id) },
      outcomes: out };
    console.log(JSON.stringify({ totals: report.totals, counts_before: before, counts, after }, null, 1));
    if (arg('--report')) fs.writeFileSync(arg('--report')!, JSON.stringify(report, null, 1) + '\n');
  } finally { await db.close?.(); }
}
