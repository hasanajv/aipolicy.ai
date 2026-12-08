// Applies the final decisions of the independent judges on the 15 held Incident Map cases (owner decision 17 of
// 8 Dec 2026: no human review queue; every held record gets a final publish/reject decision from independent judges).
//
//   npx tsx scripts/adjudication-apply-incidents-2026-12-08.mts --db <DATABASE_URL> [--dry] [--report <file.json>] [--names <file>]
//
// Input: data/research-2026-12/adjudication/incidents-final.jsonl (one decision per case; judges A and B plus the
// tie-breaker). The free-form fixes of that file are written out below, per case, as field values; each is checked
// against the case as it stands (a text replacement that no longer finds its sentence stops the run).
//
// How it writes (the Incident Map's own functions, so the case trail, the record versions and the activity log are kept):
//   - edit:    incidents/store.ts setFields / replaceSources / replaceTimeline + addHistory (a new record version with the
//              provenance in its reason) + the activity log (admin_audit); a published case also gets a public change line.
//   - publish: incidents/store.ts publishCase, by a bulk actor whose name starts with "import", so the case is labelled
//              "not yet reviewed by a person" (modules/evidence/verification.ts isBulkActor).
//   - reject:  incidents/store.ts moveCase 'rejected' with the reason (never deleted); a merge sets merged_into.
// The hold (hold_reason) and the collector's note for the reviewer (review_note) are cleared on every decided case: the
// decision settles them. Their text is kept in the internal notes (editor_notes) and in the case trail.
// Afterwards the unified review list (rev_tasks), the review schedule and the search index are brought in step, so the
// admin review screens no longer list these cases as waiting.
//
// --names: a local file (never committed) with the private individuals' names, one per line; the run stops if any of them
// appears in a public field, source title or source address of a case it publishes or edits.
// Idempotent: a case already in its final state is left as it is.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../src/db.js';
import { openDb } from '../src/open-db.js';
import { audit } from '../src/admin/auth.js';
import { addChange, addHistory, diffFields, eventContent, guardPublished, caseAfter, checklist, loadCase, moveCase, publishCase, replaceSources, replaceTimeline, setFields, sourceContent,
  PUBLIC_FIELDS, type FieldDiff } from '../src/incidents/store.js';
import { FIELD_LABELS, LEGAL_STATUSES, TEXT_FIELDS, ARRAY_FIELDS } from '../src/incidents/constants.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FINAL = path.resolve(HERE, '../data/research-2026-12/adjudication/incidents-final.jsonl');
export const ACTOR = 'import (adjudication 2026-12-08, owner decision 17: independent judges, not yet reviewed by a person)';
const STAFF = { id: null as unknown as string, name: ACTOR };
const REOPENED = '2026-12-08T00:00:00.000Z';

type Src = { url: string; title?: string | null; publisher?: string | null; type?: string | null; date?: string | null; language?: string | null; supports?: string | null; quote?: string | null };
type Ev = { date: string | null; event: string; source: number | null };
interface Plan {
  fields?: Record<string, unknown>;
  /** [old, new] text replacements in a field (the old text must be found exactly once). */
  replace?: [field: string, from: string, to: string][];
  /** appended to the field's current text, after a space. */
  append?: Record<string, string>;
  /** changes to the sources: quote/field edits by index, sources removed by index, sources added. */
  sourceEdits?: { index: number; set: Partial<Src> }[];
  dropSources?: number[];
  addSources?: Src[];
  /** the timeline after the change (null: unchanged); events added (sorted by date with the rest). */
  timeline?: (cur: Ev[], n: (url: string) => number) => Ev[];
  /** a change of the legal status, with the source that establishes it (among the sources after the change). */
  status?: { legal_status: string; status_as_of: string; source_url: string };
  internalNote?: string;
  publicNote?: string;
  merged_into?: string;
}

// ------------------------------------------------------------------ the fixes, per case (from incidents-final.jsonl)
const PLANS: Record<string, Plan> = {
  'IM-0A115D': { fields: { title: 'Brazil: regulator suspends cryptocurrency payments for World ID iris scans' } },
  'IM-4D976C': { fields: { title: 'Italy: eCampus University fined EUR 50,000 for facial recognition in online courses' } },
  'IM-DB69BB': { fields: { title: 'Victoria: child protection worker used ChatGPT for a court report; regulator orders ban' } },
  'IM-531398': { fields: { title: 'Canada: regulators find OpenAI trained ChatGPT on personal data without valid consent' } },
  'IM-724C3B': { fields: { title: 'UK police database face search: test finds more false matches for some groups' } },
  'IM-685F77': { fields: { title: 'Netherlands: rights institute finds Facebook job-advert algorithm discriminates by sex',
    case_name: 'College voor de Rechten van de Mens, oordeel 2025-17 (Global Witness and Stichting Bureau Clara Wichmann v. Meta Platforms Ireland Ltd.)' } },
  'IM-BCF0C2': { fields: { title: 'Italy: Character.AI operator fined EUR 158,000; gaps in protection of minors found', date_start: '2024-04' } },

  'IM-2B81E7': {
    replace: [['summary', 'She was held for about five months', 'She was held for more than five months (one report says nearly six)']],
    sourceEdits: [{ index: 1, set: { quote: 'These are allegations contained in a civil complaint. No response has been filed as of this writing.' } }],
  },

  'IM-88DC4F': {
    fields: {
      title: 'Florida: man arrested 300 miles from home after facial recognition result; lawsuit filed',
      date_start: '2024-08',
      summary: 'According to a federal lawsuit filed on 10 June 2026 and announced by the ACLU, and press reports, a Florida man was arrested at his home in August 2024 on a child-luring accusation in Jacksonville Beach, more than 300 miles away, after a search of a statewide facial recognition system maintained by the Pinellas County Sheriff\'s Office returned him as a possible match; press reports say a database flagged him as a "93% match". He spent a night in jail; prosecutors dropped the charges in October 2024. He is suing the Jacksonville Beach Police Department and the Jacksonville and Pinellas County sheriff\'s offices for damages and policy changes. The claims are unproven; the Pinellas County Sheriff\'s Office disputes them.',
      outcome: 'Charges dropped by the state attorney\'s office in October 2024 (as reported). Lawsuit pending; damages and policy changes sought, not awarded.',
      people_affected: 'one person; spent a night in jail, as reported',
    },
    sourceEdits: [{ index: 1, set: { quote: 'Facial recognition results are never matches' } }],
    // The complaint's address carries the plaintiff's surname: it leaves the public source list (kept in the internal
    // notes), and with it the exact dates only it supports.
    dropSources: [2],
    timeline: () => [
      { date: '2024-08', event: 'Arrest at the man\'s home, as reported.', source: 0 },
      { date: '2024-10', event: 'The state attorney\'s office drops the charges, as reported.', source: 1 },
      { date: '2026-06-10', event: 'Federal lawsuit filed, as announced by the ACLU.', source: 0 },
    ],
    internalNote: 'Complaint (court filing, copy published by the ACLU) removed from the public sources because its address carries the plaintiff\'s surname: https://assets.aclu.org/live/uploads/2026/06/ (file "…-v-City-of-Jacksonville-Beach-Complaint-1.pdf"). Exact dates that only it supported were reduced to the month.',
  },

  'IM-AD1B5B': {
    fields: {
      date_start: '2025-09',
      place: 'United States (crashes reported in Louisiana, Missouri and Utah, among others)',
      summary: 'On 21 September 2026 the US road-safety regulator NHTSA opened a preliminary evaluation after notice of five crashes in which vehicles fitted with comma.ai after-market devices reportedly struck stopped or slowly moving vehicles in the same lane. NHTSA says two crashes resulted in three deaths and four of the five contributed to non-fatal injuries to eleven other people. It says preliminary data suggest the system may not have adequately detected or responded to the vehicles ahead. The inquiry covers an estimated 30,000 devices. No finding has been made. NHTSA does not give the crash dates; the earliest cited crash report found in its public crash data is from September 2025.',
    },
    append: { subject_position: 'In its crash report on the fatal crash of February 2026 in Louisiana, the company says the device "appears to have been running 3rd party non-comma software" (as reported by Electrek).' },
    addSources: [
      { url: 'https://static.nhtsa.gov/odi/ffdd/sgo-2021-01/SGO-2021-01_Incident_Reports_ADAS.csv', title: 'Standing General Order 2021-01 incident reports (ADAS), data file', publisher: 'NHTSA', type: 'regulator_decision',
        supports: 'Incident months of the crash reports cited in the ODI resume (earliest found: September 2025)' },
      { url: 'https://electrek.co/2026/09/24/comma-ai-openpilot-nhtsa-investigation-crashes/', title: 'comma.ai openpilot NHTSA investigation (crash reports)', publisher: 'Electrek', type: 'press', date: '2026-09-24',
        supports: 'Crash dates and places; the company\'s crash-report wording', quote: 'In its report, comma says the device "appears to have been running 3rd party non-comma software," meaning a fork of openpilot.' },
    ],
    internalNote: 'Start date is the earliest crash found by Electrek in NHTSA\'s public Standing General Order data (four of the five crash reports); the fifth report is not public, so an earlier crash cannot be excluded.',
  },

  'IM-C1E34A': {
    fields: {
      title: 'Hamburg: EUR 492,000 fine for not explaining automated credit card refusals',
      date_start: '2025',
      summary: 'Hamburg\'s data protection authority fined a financial-sector company EUR 492,000. Several customers\' credit card applications had been refused by automated decisions despite good creditworthiness, and when they asked for the reasons the company did not adequately meet its information duties. The authority says the company cooperated and accepted the fine. The company is not named, and the authority does not say when the refusals took place; the fine was announced on 30 September 2025.',
    },
    addSources: [
      { url: 'https://datenschutzarchiv.org/fileadmin/Dokumente/2025/TB_Hamburg_LfD_34_2025_de.pdf', title: '34. Tätigkeitsbericht Datenschutz 2025, section V.3, p. 158 (archive copy)', publisher: 'Hamburgischer Beauftragter für Datenschutz und Informationsfreiheit',
        type: 'official_report', date: '2025', language: 'de', supports: 'Credit card applications refused by an automated system without adequate explanation; the fine',
        quote: 'In den zugrunde liegenden Beschwerdefällen hatte das Unternehmen online gestellte Kreditkartenanträge mittels eines automatisierten Systems abgelehnt, ohne den Antragstellenden ausreichend zu erklären, warum ihre Anträge trotz guter Bonität nicht erfolgreich waren.' },
    ],
    internalNote: 'date_start is the year the fine was announced; the authority does not say when the refusals took place (same convention as IM-ACCBCA).',
  },

  'IM-FF24E7': {
    fields: {
      title: 'West Midlands Police report cited a football match that never took place; Copilot error',
      subject_position: 'The chief constable first told the inspectorate, and on 6 January 2026 the Home Affairs Committee, that the force did not use AI tools in preparing the report. In a letter to the committee of 12 January 2026 he said the erroneous result arose from the use of Microsoft Copilot, apologised, and said his earlier belief that a Google search was the source "was honestly held and there was no intention to mislead the Committee". He retired on 16 January 2026, as reported.',
      status_as_of: '2026-01-19',
    },
    replace: [['summary', 'The inspectorate recorded that the chief constable told it and a parliamentary committee that no AI tools were used, but that another force interviewee said the statement came from a search with Microsoft Copilot and called it "an AI hallucination".',
      'The chief constable first told the inspectorate and a parliamentary committee that no AI tools were used; another force interviewee told the inspectorate the statement came from a search with Microsoft Copilot and called it "an AI hallucination". On 12 January 2026 the chief constable wrote to the committee that the error did arise from Microsoft Copilot and apologised.']],
    addSources: [
      { url: 'https://www.theregister.com/2026/01/19/copper_chief_cops_it_after/', title: 'Copper chief cops it after AI error (letter of 12 January 2026; retirement)', publisher: 'The Register', type: 'press', date: '2026-01-19',
        supports: 'The chief constable\'s letter of 12 January 2026 (Copilot as the source of the error); retirement on 16 January 2026' },
      { url: 'https://www.skysports.com/football/news/12040/13494110/police-chief-apologises-for-erroneous-maccabi-tel-aviv-fan-ban-evidence-for-aston-villa-europa-league-match-blaming-ai', title: 'Police chief apologises for erroneous Maccabi Tel Aviv fan ban evidence, blaming AI', publisher: 'Sky Sports', type: 'press',
        supports: 'Quotes the chief constable\'s letter to the Home Affairs Committee', quote: 'Instead, the "erroneous result" arose from the use of the artificial intelligence tool Microsoft Copilot.' },
    ],
    internalNote: 'The chief constable\'s letter to the Home Affairs Committee (https://committees.parliament.uk/publications/51041/documents/282958/default/) could not be opened (HTTP 403); it is cited through The Register and Sky Sports.',
  },

  'IM-A9EF22': {
    // The judges' summary (132 words) shortened to the checklist's limit (125) without changing what it says.
    fields: {
      title: 'Essex Police paused live facial recognition after a study found possible racial bias',
      date_start: '2024-08',
      summary: 'Essex Police paused its live facial recognition deployments after a University of Cambridge study it had commissioned, published in March 2026, found the system more likely to correctly identify men than women and statistically significantly more likely to correctly identify Black participants than participants from other ethnic groups. The study used 188 volunteers at a real deployment; it found wrong identifications extremely rare, and four of the six it saw involved Black people, a result it called suggestive rather than conclusive. A second study, by the National Physical Laboratory, found no statistically significant bias, as reported. The regulator disclosed the pause in March 2026. The force said it had revised its policies and would deploy again. No wrongly stopped person is documented',
      subject_position: 'Essex Police (statement to the press, March 2026): it commissioned two independent studies; "The first of these indicated there was a potential bias in the positive identification rate, while the second suggested there was no statistical relevant bias in the results." It paused deployments while working with the software provider, sought further academic assessment, and said: "we have revised our policies and procedures and are now confident that we can start deploying this important technology". The force\'s own web pages could not be opened (HTTP 403).',
      system_name: 'Live facial recognition (algorithm by Corsight AI, software by Digital Barriers, as reported by trade press)',
      developer: 'Corsight AI; Digital Barriers (as reported)',
      outcome: 'Deployments paused by the force; policies revised; ICO audit recommendations being implemented. Trade press, citing the supplier, reports that deployments resumed in April 2026. Sources differ on when the pause began (the trade report says August 2025); the regulator says only \'before our audit\'.',
      evidence_grade: 'B',
    },
    addSources: [
      { url: 'https://libertyinvestigates.org.uk/articles/essex-police-live-facial-recognition-racial-bias-black-people/', title: 'Essex Police live facial recognition: study finds racial bias (with the Guardian)', publisher: 'Liberty Investigates (with the Guardian)', type: 'press', date: '2026-03-19',
        supports: 'The Cambridge study (188 participants, Chelmsford), its findings by sex and ethnicity, the second (NPL) study', quote: 'Essex police commissioned University of Cambridge academics to conduct a study, which involved 188 actors walking past cameras being actively deployed from marked police vans in Chelmsford.' },
      { url: 'https://www.theregister.com/on-prem/2026/03/20/uk-cops-suspend-live-facial-recog-as-study-finds-racial-bias/5228855', title: 'UK cops suspend live facial recog as study finds racial bias', publisher: 'The Register', type: 'press', date: '2026-03-20',
        supports: 'Four of six false positives involved Black people ("suggestive rather than conclusive"); the force\'s statement', quote: 'Based on the fact there was potential bias the force decided to pause deployments while we worked with the algorithm software provider to review the results and seek to update the software.' },
      { url: 'https://www.biometricupdate.com/202607/essex-police-resume-corsight-ai-lfr-with-57-arrests-no-false-matches', title: 'Essex Police resume Corsight AI LFR', publisher: 'Biometric Update', type: 'press', date: '2026-07-28',
        supports: 'Redeployment from April 2026; suppliers (Corsight AI, Digital Barriers)', quote: 'Corsight supplies the facial recognition algorithms, and Digital Barriers supplies the software and cloud solutions they run on.' },
      { url: 'https://www.biometricupdate.com/202409/facial-recognition-for-essex-police-rolls-out-in-a-heavily-surveilled-environment', title: 'Facial recognition for Essex Police rolls out', publisher: 'Biometric Update', type: 'press', date: '2024-09-03',
        supports: 'First deployments in August 2024 (start date)' },
    ],
    status: { legal_status: 'study_or_audit_finding', status_as_of: '2026-07-28', source_url: 'https://libertyinvestigates.org.uk/articles/essex-police-live-facial-recognition-racial-bias-black-people/' },
    internalNote: 'Study and the force\'s statement read through press reports (Liberty Investigates/Guardian; The Register); essex.police.uk HTTP 403. A second study (National Physical Laboratory) found no statistically significant bias. No wrongly stopped person is documented. Tie-break (judge A reject, judge B publish): published as a study finding (status group "reported"), not as established.',
  },

  // ---------------------------------------------------------------- rejected
  'IM-775930': {
    fields: {
      case_name: '[Student] v. Cleveland State University, No. 1:21-cv-00500 (N.D. Ohio)',
      outcome: 'Summary judgment for the student (22 Aug 2022) and amended opinion on relief (20 Dec 2022). On 4 December 2023 the Sixth Circuit vacated the district court\'s judgment, dismissed the appeals and remanded with instructions to dismiss the complaint, after the student\'s death in February 2023 (as reported). The appeals court did not rule on whether room scans are lawful.',
    },
    addSources: [
      { url: 'https://news.bloomberglaw.com/litigation/cleveland-state-dodges-room-scan-order-after-plaintiffs-death', title: 'Cleveland State Dodges Room-Scan Order After Plaintiff\'s Death', publisher: 'Bloomberg Law', type: 'press', date: '2023-12-05',
        supports: 'The Sixth Circuit vacated the judgment as moot after the plaintiff\'s death' },
      { url: 'https://honorlock.com/room-scans-faq/', title: 'Room Scans FAQs (update of December 4, 2023)', publisher: 'Honorlock (vendor named in the case; interested source)', date: '2023-12-04',
        supports: 'Sixth Circuit order of 4 December 2023: judgment vacated, remanded with instructions to dismiss' },
    ],
    status: { legal_status: 'decision_annulled', status_as_of: '2023-12-04', source_url: 'https://news.bloomberglaw.com/litigation/cleveland-state-dodges-room-scan-order-after-plaintiffs-death' },
  },
  'IM-B8CCF1': { merged_into: 'IM-17D8D8' },
  // the case IM-B8CCF1 is merged into (published): the Canadian finding is added
  'IM-17D8D8': {
    // The judges' sentence replaces 'No decision has been issued.'; with it the summary would have 144 words, so the
    // earlier sentences are tightened (no fact dropped) to stay within the checklist's limit of 125 words.
    fields: { summary: 'In early January 2026 it was widely reported that Grok, the AI chatbot on X, was being used to alter photographs of real people, mainly women and some children, into sexualised images without consent. X said it had implemented measures to prevent this. Ofcom opened a UK Online Safety Act investigation on 12 January 2026 (in a new phase since October 2026), and the European Commission opened Digital Services Act proceedings on 26 January 2026 on whether X assessed and mitigated the risks of Grok. On 11 June 2026 Canada\'s privacy commissioner found that X Corp. and xAI had not obtained valid consent to use personal information to generate sexualised deepfakes; the companies disagreed. No decision has been issued in the EU or UK.',
      outcome: 'Investigations open in the EU and UK; X restricted the feature. No finding of infringement in the EU or UK. In Canada the privacy commissioner found on 11 June 2026 that the companies had not obtained valid consent and considers the matter well-founded and not resolved; the companies disagreed. No fine stated.' },
    append: { subject_position: 'Canada\'s commissioner records that X Corp. and xAI disagreed with its conclusions and said they take all reasonable steps to prevent such content.' },
    addSources: [
      { url: 'https://www.priv.gc.ca/en/opc-actions-and-decisions/investigations/investigations-into-businesses/2026/pipeda-2026-004/', title: 'PIPEDA Findings #2026-004: Commissioner-initiated complaints concerning X Corp.\'s and X.AI LLC\'s compliance with PIPEDA', publisher: 'Office of the Privacy Commissioner of Canada',
        type: 'regulator_decision', date: '2026-06-11', supports: 'Canadian finding: no valid consent; well-founded and not resolved; the companies disagreed',
        quote: 'Consequently, the OPC considers this matter to be well-founded (and not resolved at the date of this report).' },
    ],
    timeline: (cur, n) => [...cur,
      { date: '2026-01-15', event: 'Canada\'s privacy commissioner initiates two complaints against X Corp. and xAI under PIPEDA.', source: n('https://www.priv.gc.ca/en/opc-actions-and-decisions/investigations/investigations-into-businesses/2026/pipeda-2026-004/') },
      { date: '2026-06-11', event: 'Canada\'s privacy commissioner finds that X Corp. and xAI did not obtain valid consent to generate sexualised deepfakes of identifiable people; it considers the matter well-founded and not resolved. The companies disagreed.', source: n('https://www.priv.gc.ca/en/opc-actions-and-decisions/investigations/investigations-into-businesses/2026/pipeda-2026-004/') },
    ].sort((a, b) => String(a.date ?? '').localeCompare(String(b.date ?? ''))),
    publicNote: 'Added the finding of Canada\'s privacy commissioner of 11 June 2026 (merged from a separate entry of the same incident).',
  },
};
const OTHER_COUNTRIES_ADD: Record<string, string[]> = { 'IM-17D8D8': ['CA'] };

// ------------------------------------------------------------------ helpers
interface Decision { id: string; decision: 'publish' | 'reject'; basis: string; reason: string; fixes: { field: string; value: unknown }[]; sources_reopened_by_tiebreaker?: string[]; judge_A: string; judge_B: string }
const readFinal = (): (Decision & { line: number })[] => fs.readFileSync(FINAL, 'utf8').split('\n').map((l, i) => [l, i + 1] as const).filter(([l]) => l.trim()).map(([l, line]) => ({ ...JSON.parse(l), line }));
const stateReasonOf = (d: Decision) => String(d.fixes.find((f) => f.field === 'state_reason')?.value ?? d.reason).slice(0, 1500);
const PUBLIC_TEXT = [...TEXT_FIELDS, 'case_name'] as string[];

/** Private individuals' names must not appear in anything public of a case. */
function namesIn(c: any, names: string[]): string[] {
  if (!names.length) return [];
  const pub = [...PUBLIC_TEXT.map((f) => c[f]), ...(ARRAY_FIELDS as readonly string[]).flatMap((f) => c[f] ?? []), ...(c.sources ?? []).flatMap((s: any) => [s.url, s.title, s.publisher, s.quote, s.supports]), ...(c.timeline ?? []).map((t: any) => t.event)]
    .filter((x) => typeof x === 'string').join('\n').toLowerCase();
  return names.filter((n) => pub.includes(n.toLowerCase()));
}

export interface Outcome { id: string; line: number | null; decision: string; before: string; after: string; changed: string[]; note?: string; open?: string[] }

async function edit(db: Db, id: string, plan: Plan, o: { provenance: string; reopened: Set<string>; clearHold: boolean; names: string[]; dry: boolean }): Promise<{ changed: string[]; case: any }> {
  return db.transaction(async (tx) => {
    await tx.query(`SELECT 1 FROM im_cases WHERE id = $1 FOR UPDATE`, [id]);
    const cur = await loadCase(tx, id);
    if (!cur) throw new Error(`${id}: not found`);
    const patch: Record<string, unknown> = { ...(plan.fields ?? {}) };
    for (const [f, from, to] of plan.replace ?? []) {
      const text = String(patch[f] ?? cur[f] ?? '');
      if (text.includes(to)) continue;   // already applied
      const n = text.split(from).length - 1;
      if (n !== 1) throw new Error(`${id}: the text to replace in ${f} was found ${n} times: "${from.slice(0, 80)}"`);
      patch[f] = text.replace(from, to);
    }
    for (const [f, add] of Object.entries(plan.append ?? {})) { const text = String(patch[f] ?? cur[f] ?? '').trim(); if (!text.includes(add)) patch[f] = `${text} ${add}`.trim(); }
    for (const [f, codes] of Object.entries(OTHER_COUNTRIES_ADD[id] ? { other_countries: OTHER_COUNTRIES_ADD[id]! } : {})) patch[f] = [...new Set([...(cur[f] ?? []), ...codes])];
    if (plan.status) Object.assign(patch, { legal_status: plan.status.legal_status, status_as_of: plan.status.status_as_of, status_source_url: plan.status.source_url });
    // internal notes: the decision, the hold and the collector's note it settles (kept, never lost)
    const notes: string[] = [];
    if (plan.internalNote && !String(cur.editor_notes ?? '').includes(plan.internalNote)) notes.push(plan.internalNote);
    if (o.clearHold) {
      if (cur.hold_reason) notes.push(`Hold settled by the adjudication (${o.provenance}). The hold read: ${cur.hold_reason}`);
      if (cur.review_note) notes.push(`Note for the reviewer, settled by the adjudication: ${cur.review_note}`);
      patch.hold_reason = null; patch.review_note = null;
    }
    if (notes.length) patch.editor_notes = [cur.editor_notes, ...notes].filter(Boolean).join('\n\n').slice(0, 20000);

    // sources: edits, removals, additions; every address the tie-breaker re-opened (HTTP 200) is recorded as opening
    let sources: any[] = cur.sources.map((s: any) => ({ ...sourceContent(s), retrieved_at: s.retrieved_at, http_status: s.http_status }));
    for (const e of plan.sourceEdits ?? []) { if (!sources[e.index]) throw new Error(`${id}: no source ${e.index}`); sources[e.index] = { ...sources[e.index], ...e.set }; }
    const dropped = new Set((plan.dropSources ?? []).map((i) => cur.sources[i]?.url));
    sources = sources.filter((s) => !dropped.has(s.url));
    for (const a of plan.addSources ?? []) if (!sources.some((s) => s.url === a.url)) sources.push({ url: a.url, title: a.title ?? null, publisher: a.publisher ?? null, type: a.type ?? null, date: a.date ?? null, language: a.language ?? null, supports: a.supports ?? null, quote: a.quote ?? null, retrieved_at: null, http_status: null });
    for (const s of sources) if (o.reopened.has(s.url) && !(s.http_status >= 200 && s.http_status < 400)) { s.http_status = 200; s.retrieved_at = REOPENED; }
    const n = (url: string) => { const i = sources.findIndex((s) => s.url === url); if (i < 0) throw new Error(`${id}: no source ${url}`); return i; };
    // timeline: source indexes follow the sources after a removal
    let timeline: Ev[] = cur.timeline.map(eventContent);
    if (plan.timeline) {
      const already = plan.timeline === PLANS['IM-17D8D8']!.timeline && timeline.some((t) => /PIPEDA/.test(t.event));
      if (!already) timeline = plan.timeline(timeline, n);
    } else if (dropped.size) timeline = timeline.map((t) => ({ ...t, source: t.source == null ? null : (() => { const u = cur.sources[t.source]?.url; return u && !dropped.has(u) ? n(u) : null; })() }));

    const diff: FieldDiff[] = diffFields(cur, patch);
    const srcChanged = JSON.stringify(cur.sources.map(sourceContent)) !== JSON.stringify(sources.map(sourceContent));
    const healthChanged = sources.some((s) => { const old = cur.sources.find((x: any) => x.url === s.url); return old && old.http_status !== s.http_status; });
    const tlChanged = JSON.stringify(cur.timeline.map(eventContent)) !== JSON.stringify(timeline.map(eventContent));
    if (srcChanged) diff.push({ field: 'sources', from: cur.sources.map((x: any) => x.url), to: sources.map((x) => x.url) });
    if (tlChanged) diff.push({ field: 'timeline', from: cur.timeline.map((t: any) => `${t.date ?? ''} ${t.event}`.trim()), to: timeline.map((t) => `${t.date ?? ''} ${t.event}`.trim()) });
    const after = caseAfter(cur, Object.fromEntries(diff.filter((d) => d.field !== 'sources' && d.field !== 'timeline').map((d) => [d.field, d.to])), srcChanged || healthChanged ? sources : undefined);
    after.timeline = timeline;
    const leak = namesIn(after, o.names);
    if (leak.length) throw new Error(`${id}: a private individual's name would remain in a public field (${leak.length} name(s)); stopped`);
    if (plan.status && !after.sources.some((s: any) => s.url === plan.status!.source_url)) throw new Error(`${id}: the status source is not among the sources`);
    // a published case must keep passing its checklist (no override: the importer is not an admin)
    guardPublished(cur, after, { anyway: false, canOverride: false });
    if (!diff.length && !healthChanged) return { changed: [], case: after };
    if (o.dry) return { changed: diff.map((d) => d.field), case: after };

    const changed = diff.map((d) => d.field);
    const values = Object.fromEntries(diff.filter((d) => d.field !== 'sources' && d.field !== 'timeline').map((d) => [d.field, d.to]));
    await tx.query(`UPDATE im_cases SET edited_fields = $2::text[], edited_at = now(), edited_by = $3, updated_at = now() WHERE id = $1`, [id, [...new Set([...(cur.edited_fields ?? []), ...changed])], ACTOR]);
    await setFields(tx, id, values, plan.status ? 'status_review_due = false' : '');
    if (srcChanged || healthChanged) await replaceSources(tx, id, sources);
    if (tlChanged) await replaceTimeline(tx, id, timeline);
    const statusDiff = diff.filter((d) => d.field === 'legal_status');
    await addHistory(tx, id, ACTOR, 'edited', diff.filter((d) => d.field !== 'legal_status'), `Fixes and redactions of the independent judges applied (${o.provenance}).${healthChanged ? ' Sources re-opened by the judges on 8 Dec 2026 recorded as opening (HTTP 200).' : ''}`);
    if (statusDiff.length) await addHistory(tx, id, ACTOR, 'status_changed', statusDiff, `Legal status set by the independent judges (${o.provenance}); source: ${plan.status!.source_url}`);
    const pub = changed.filter((f) => PUBLIC_FIELDS.includes(f));
    if (cur.state === 'published' && pub.length) await addChange(tx, id, statusDiff.length ? 'status_changed' : 'updated', plan.publicNote ?? `Updated: ${pub.map((f) => (FIELD_LABELS[f] ?? f).toLowerCase()).join(', ')}.`, ACTOR);
    return { changed, case: after };
  });
}

export async function applyIncidentAdjudication(db: Db, o: { dry?: boolean; names?: string[]; log?: (s: string) => void } = {}) {
  const log = o.log ?? (() => {});
  const names = o.names ?? [];
  const out: Outcome[] = [];
  const finals = readFinal();
  if (finals.length !== 15) throw new Error(`expected 15 decisions, found ${finals.length}`);
  for (const d of finals) if (!PLANS[d.id]) throw new Error(`${d.id}: no plan written for this decision`);
  for (const d of finals) {
    const plan = PLANS[d.id]!;
    const provenance = `owner decision 17 of 8 Dec 2026; data/research-2026-12/adjudication/incidents-final.jsonl line ${d.line}; judge A ${d.judge_A}, judge B ${d.judge_B}; ${d.basis}`;
    // Addresses re-opened on 8 Dec 2026 (HTTP 200): those the tie-breaker lists and, for a case both judges publish, the
    // case's own sources (each judge's reason records re-opening them).
    const reopened = new Set(d.sources_reopened_by_tiebreaker ?? []);
    if (d.decision === 'publish' && d.judge_A === 'publish' && d.judge_B === 'publish') for (const s of (await loadCase(db, d.id))?.sources ?? []) reopened.add(s.url);
    if (d.id === 'IM-A9EF22') reopened.add('https://ico.org.uk/about-the-ico/media-centre/news-and-blogs/2026/03/why-data-protection-lies-at-the-heart-of-responsible-police-use-of-facial-recognition-technology/');
    const before = (await db.query<{ state: string }>(`SELECT state FROM im_cases WHERE id = $1`, [d.id])).rows[0]?.state;
    if (!before) throw new Error(`${d.id}: not in the database`);
    const target = d.decision === 'publish' ? 'published' : 'rejected';
    if (before === target) { out.push({ id: d.id, line: d.line, decision: d.decision, before, after: before, changed: [], note: 'already in its final state' }); continue; }
    if (before !== 'in_review') throw new Error(`${d.id}: state ${before}, expected in_review`);
    const r = await edit(db, d.id, plan, { provenance, reopened, clearHold: true, names, dry: !!o.dry });
    if (r.changed.length && !o.dry) await audit({ db }, STAFF, 'edited a case of the AI Incident Map (independent judges, owner decision 17)', d.id, { fields: r.changed, source: 'adjudication/incidents-final.jsonl', line: d.line });
    if (d.decision === 'publish') {
      const open = checklist({ ...r.case, state: 'in_review' }).filter((x) => !x.ok).map((x) => x.text);
      if (open.length) throw new Error(`${d.id}: the checklist is still open after the fixes: ${open.join(' | ')}`);
      if (!o.dry) {
        await db.transaction(async (tx) => {
          await publishCase(tx, d.id, { by: ACTOR });
          await addHistory(tx, d.id, ACTOR, 'note', [], `Published under owner decision 17 (no human review queue) after the decision of the independent judges: not yet reviewed by a person. ${provenance}.`);
        });
        await audit({ db }, STAFF, 'published a case of the AI Incident Map (independent judges, owner decision 17; not yet reviewed by a person)', d.id, { line: d.line, basis: d.basis });
      }
      out.push({ id: d.id, line: d.line, decision: d.decision, before, after: o.dry ? before : 'published', changed: r.changed });
    } else {
      const reason = stateReasonOf(d);
      if (!o.dry) {
        await db.transaction(async (tx) => {
          await moveCase(tx, d.id, 'rejected', { by: ACTOR, reason });
          if (plan.merged_into) {
            await tx.query(`UPDATE im_cases SET merged_into = $2, updated_at = now() WHERE id = $1`, [d.id, plan.merged_into]);
            await addHistory(tx, d.id, ACTOR, 'merged_into', [{ field: 'merged_into', from: null, to: plan.merged_into }], `${reason} (${provenance})`);
          }
        });
        await audit({ db }, STAFF, 'rejected a case of the AI Incident Map (independent judges, owner decision 17; unpublished, kept)', d.id, { reason, line: d.line, ...(plan.merged_into ? { merged_into: plan.merged_into } : {}) });
      }
      out.push({ id: d.id, line: d.line, decision: d.decision, before, after: o.dry ? before : 'rejected', changed: r.changed, note: reason });
      if (plan.merged_into) {
        const keep = PLANS[plan.merged_into]!;
        const k = await edit(db, plan.merged_into, keep, { provenance: `${provenance}; merged from ${d.id}`, reopened, clearHold: false, names, dry: !!o.dry });
        if (k.changed.length && !o.dry) await audit({ db }, STAFF, 'edited a published case of the AI Incident Map (independent judges, owner decision 17: merge)', plan.merged_into, { fields: k.changed, merged_from: d.id, line: d.line });
        const st = (await db.query<{ state: string }>(`SELECT state FROM im_cases WHERE id = $1`, [plan.merged_into])).rows[0]!.state;
        out.push({ id: plan.merged_into, line: null, decision: `merge target of ${d.id}`, before: st, after: st, changed: k.changed });
      }
    }
    log(`${d.id}: ${d.decision} (${out.filter((x) => x.id === d.id)[0]?.changed.join(', ') || 'no field changes'})`);
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const arg = (name: string) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
  const url = arg('--db') ?? process.env.DATABASE_URL;
  if (!url) { console.error('Give the database with --db or DATABASE_URL.'); process.exit(2); }
  const dry = process.argv.includes('--dry');
  const names = arg('--names') ? fs.readFileSync(arg('--names')!, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean) : [];
  const db = await openDb(url);
  try {
    const out = await applyIncidentAdjudication(db, { dry, names, log: (s) => console.log(s) });
    const after: Record<string, unknown> = {};
    if (!dry) {
      const step = async (name: string, f: () => Promise<unknown>) => { try { after[name] = await f(); } catch (e) { after[name] = { error: (e as Error).message.slice(0, 300) }; } };
      await step('review_schedule', async () => { const { refreshReviewSchedule } = await import('../src/incidents/review.js'); await refreshReviewSchedule(db); return { ok: true }; });
      await step('review_tasks', async () => { const { syncReview } = await import('../src/modules/review/sync.js'); await syncReview(db, 'adjudication-apply'); return { ok: true }; });
      await step('search', async () => { const { runSearchSync } = await import('../src/jobs/search-sync.js'); await runSearchSync(db, 'adjudication-apply'); return { ok: true }; });
    }
    const counts = (await db.query<{ state: string; n: number }>(`SELECT state, count(*)::int AS n FROM im_cases GROUP BY 1 ORDER BY 1`)).rows;
    const waiting = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM im_cases WHERE state IN ('candidate','in_review')`)).rows[0]!.n;
    const tasks = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM rev_tasks WHERE queue = 'incident_case' AND state <> 'resolved'`).then((r) => r.rows[0]!.n).catch(() => null);
    const report = { date: '2026-12-08', dry, actor: ACTOR, input: 'data/research-2026-12/adjudication/incidents-final.jsonl', outcomes: out, after, counts, waiting_in_review: waiting, open_review_tasks_incident_case: tasks };
    console.log(JSON.stringify({ counts, waiting_in_review: waiting, open_review_tasks_incident_case: tasks, after }, null, 1));
    if (arg('--report')) fs.writeFileSync(arg('--report')!, JSON.stringify(report, null, 1) + '\n');
  } finally { await db.close?.(); }
}
