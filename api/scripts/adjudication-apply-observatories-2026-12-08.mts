// Applies the final decisions of the independent judges on the 223 held or candidate records of eight observatories —
// Research Publications (160), AI Socioeconomic Evidence (16), Observatory developments (25), AI Risk Register (10), Safety
// Commitments (6), Strategic Measures (3), Safety Frameworks (2), AI Risk Assessments by Governments (1) — owner decision 17
// of 8 Dec 2026: no human review queue; every held or candidate record gets a final publish/reject decision from
// independent judges.
//
//   npx tsx scripts/adjudication-apply-observatories-2026-12-08.mts --db <DATABASE_URL> [--dry] [--report <file.json>]
//
// Input: data/research-2026-12/adjudication/observatories-final.jsonl (one decision per record; judges A and B plus the
// tie-breaker; 136 publish, 87 reject; 180 merged fixes on 104 of the published records; no names to remove).
//
// Every fix gets a recorded disposition (report: `fixes`): applied (the value written, and where: the fix names the
// research file's field, which is sometimes a different field of the record type), already in the record, noted, or not
// applied with the reason. A fix with no disposition stops the run.
//
// How it writes (the observatory's own functions, so trails, record versions, claims and the activity log are kept):
//   - publish: observatory/store.ts applyCheckCorrections (the fixes: a trail line and a record version whose note carries
//     the provenance), then publishByOwnerDecision by a bulk actor ending in "publication" (approval basis owner_decision,
//     approval_decision naming owner decision 17: labelled "not yet reviewed by a person"), then the holds (pub_holds) are
//     decided 'published'. Links the judges asked for are proposed with proposeLink (a system step never confirms a link).
//   - reject: rejectByDecision (state rejected with the reason; never deleted); holds decided 'rejected'.
//   - every decision: an activity-log line (admin_audit).
//   - other_countries is a column every observatory record has but none of these eight record types lists as an editable
//     field; it is written on the record just before the correction, whose record version (a full snapshot) carries it,
//     and the trail note names it.
// The monthly run-stamp gate (modules/publishing/monthly-gate.ts, migration 358; fail closed) refuses to publish items a
// collector brought in without a run stamp after the first release of their database closed: only the owner's approval of
// a monthly update releases them. This script never stamps items into a run nor writes an owner's approval; a record the
// judges decided to publish that the gate refuses gets the fixes (a new version) and stays in review, listed in the report
// (`decided_publish_not_published`) with the reason.
// Open possible-duplicate pairs with a record of the file are settled by the same decisions (both sides re-opened as
// separate sources by the judges → different). Afterwards the unified review list (rev_tasks) and the search index are
// brought in step, so the admin review screens no longer list these records as waiting for the owner.
// Idempotent: a record already in its final state is left as it is.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../src/db.js';
import { openDb } from '../src/open-db.js';
import { audit } from '../src/admin/auth.js';
import '../src/modules/datasets/index.js';
import { observatory } from '../src/modules/observatory/registry.js';
import { applyCheckCorrections, cleanValue, loadRecord, proposeLink, publishByOwnerDecision, rejectByDecision, ObservatoryError } from '../src/modules/observatory/store.js';
import type { FullRecord, ObservatoryDef, ObsSource } from '../src/modules/observatory/types.js';
import { decideHold } from '../src/modules/publishing/holds.js';
import { gateVerdict } from '../src/modules/publishing/monthly-gate.js';
import { DECISION_RELAXED_ITEMS, DECISION_RELAXED_REQUIRED } from '../src/modules/observatory/template-summary.js';
import { decidePair } from '../src/modules/dedup/decide.js';
import { TOPIC_INDEX } from '../src/modules/observatories/taxonomy.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REL = 'data/research-2026-12/adjudication/observatories-final.jsonl';
const FINAL = path.resolve(HERE, '..', REL);
export const ACTOR = 'import (adjudication 2026-12-08, owner decision 17: independent judges, not yet reviewed by a person)';
const PUBLISHER = 'Adjudication 2026-12-08 publication';   // a bulk actor (ends in "publication"): never a person's review
const STAFF = { id: null as unknown as string, name: ACTOR };
const APPROVER = 'Owner decision 17 of 8 December 2026 (no human review queue: final decision of independent judges)';
const TODAY = '2026-12-08';
const EXPECT = { decisions: 223, publish: 136, reject: 87, fixes: 180 };

interface Fix { field: string; value: unknown; quote?: string | null; from: string }
interface Decision { id: string; dataset: string; decision: 'publish' | 'reject'; basis: string; reason: string; fixes: Fix[]; redact_names: string[]; line: number }
const readFinal = (): Decision[] => fs.readFileSync(FINAL, 'utf8').split('\n').map((l, i) => [l, i + 1] as const).filter(([l]) => l.trim()).map(([l, line]) => ({ ...JSON.parse(l), line }));
const provenanceOf = (d: Decision) => `owner decision 17 of 8 Dec 2026; ${REL} line ${d.line}; ${d.basis}`;
const PRIVATE_NAMES = (): string[] => [...new Set(readFinal().flatMap((d) => d.redact_names ?? []).map((n) => n.split(' (')[0]!.trim()).filter(Boolean))];

// ------------------------------------------------------------------ the plans (fixes that are not a plain field write)
type LinkPlan = { target: string; targetDataset: string; basis: 'shared_source_document' | 'shared_entity_and_name'; note: string };
interface Plan {
  set?: Record<string, unknown>;
  /** sources added (the judges' new sources), with our role vocabulary; `supports` says what each one is for */
  addSources?: (Partial<ObsSource> & { url: string })[];
  /** a source's quote replaced: [url, new quote] */
  sourceQuote?: [string, string][];
  links?: LinkPlan[];
  relaxRequired?: string[];
  handled?: Record<string, string>;
}
const AISI = 'https://www.aisi.gov.uk/blog/incident-report-unsanctioned-agent-behaviour-during-cyber-testing'; void AISI;
const ANTH = 'https://www.anthropic.com/research/alignment-assessment-ukaisi';
const OAI_3P = 'https://openai.com/index/third-party-cyber-evaluations-involving-openai-models/';
const OAI_DETECT = 'https://openai.com/index/how-we-detect-frontier-model-misalignment'; void OAI_DETECT;
const OAI_HF = 'https://openai.com/index/hugging-face-model-evaluation-security-incident/';
const OAI_ROAD = 'https://openai.com/index/hugging-face-incident-and-the-road-ahead/';
const HF = 'https://huggingface.co/blog/security-incident-july-2026';
const RSP = 'https://assets.claude.com/616dee633636e5bd309cb73aed8622e80fe47839.pdf';
const fixVal = (id: string, field: string) => readFinal().find((d) => d.id === id)!.fixes.find((f) => f.field === field)!.value;
const quoteOfSourceFix = (id: string, url: string) => (fixVal(id, 'sources') as { url: string; quote: string }[]).find((s) => s.url.replace(/\/$/, '') === url.replace(/\/$/, ''))!.quote;
const SOURCE_URLS_DONE = 'applied: the stored sources are exactly this list (the internal research id was never stored as a source; the added pages are written as sources)';

const PLANS: Record<string, Plan> = {
  'OD-035E9578': {
    addSources: [
      { url: ANTH, title: 'Anthropic: alignment assessment with the UK AI Security Institute', publisher: 'Anthropic', source_type: 'actor_announcement', role: 'supporting', quote: quoteOfSourceFix('OD-035E9578', ANTH), supports: 'Position of the subject (Anthropic), from its own page' },
      { url: OAI_3P, title: 'OpenAI: third-party cyber evaluations involving OpenAI models', publisher: 'OpenAI', source_type: 'actor_announcement', role: 'supporting', quote: quoteOfSourceFix('OD-035E9578', OAI_3P), supports: 'Position of the subject (OpenAI), from its own page' }],
    handled: {
      sources: 'applied: the two companies\' own pages added as supporting sources, each marked as the position of the subject (our role vocabulary has no "subject_position" code), with the quoted sentence',
      source_urls: SOURCE_URLS_DONE, event_date: 'already: event_date is 2026-07-28' } },
  'OD-59241E16': {
    addSources: [
      { url: OAI_HF, title: 'OpenAI and Hugging Face partner to address security incident during model evaluation', publisher: 'OpenAI', source_type: 'actor_announcement', role: 'supporting', quote: quoteOfSourceFix('OD-59241E16', OAI_HF), supports: 'The incident, as disclosed by OpenAI (21 July 2026)' },
      { url: OAI_ROAD, title: 'OpenAI: the Hugging Face incident and the road ahead', publisher: 'OpenAI', source_type: 'actor_announcement', role: 'supporting', quote: quoteOfSourceFix('OD-59241E16', OAI_ROAD), supports: 'OpenAI\'s findings on the incident (26 Aug 2026)' },
      { url: HF, title: 'Hugging Face: security incident, July 2026', publisher: 'Hugging Face', source_type: 'actor_announcement', role: 'supporting', quote: quoteOfSourceFix('OD-59241E16', HF), supports: 'Position of the affected party (Hugging Face), from its own disclosure (16 July 2026)' }],
    handled: {
      sources: 'applied: the three disclosures added as supporting sources (OpenAI\'s incident page, OpenAI\'s findings, Hugging Face\'s own account marked as the affected party\'s position; our role vocabulary has no "establishes_event" or "affected_party_position" code)',
      source_urls: SOURCE_URLS_DONE } },
  'OD-72EDD170': {
    links: [{ target: 'MD-21AEF80A', targetDataset: 'ai-models', basis: 'shared_entity_and_name', note: 'Gemini 4 Argon: this record is the dated safety decision, MD-21AEF80A the model\'s profile (independent judges, owner decision 17: link both ways)' }],
    handled: {
      related_records: 'applied: a link to MD-21AEF80A (AI Models: Gemini 4 Argon) proposed both ways (RELATES_TO, basis shared entity and name; a system step proposes, never confirms, a link; our relation vocabulary has no "concerns_model")',
      source_urls: 'already: the record\'s only source is the DeepMind page (the internal research id was never stored as a source)' } },
  'SC-685D673C': {
    links: [{ target: 'CT-0AA9866B', targetDataset: 'commitments-tracker', basis: 'shared_source_document', note: 'Same promise (Technology Innovation Institute, Seoul Frontier AI Safety Commitments): the Safety Commitments row and the Commitments Tracker record are two views of one promise (independent judges, owner decision 17: link both ways)' }],
    handled: { related_records: 'applied: a link to CT-0AA9866B (Commitments Tracker, the same promise) proposed both ways (RELATES_TO, basis shared source document: both cite the GOV.UK commitments page)' } },
  'SC-F1C25851': {
    set: { delivery_quote: 'Responsible Scaling Policy Effective October 15, 2024' },
    sourceQuote: [[RSP, 'Responsible Scaling Policy Effective October 15, 2024']],
    handled: { 'quotes[assets.claude.com].quote': 'applied: the RSP PDF source quote and delivery_quote replaced by the words on its title page' } },
  'SF-727ADDAE': {
    set: { published_on: null, date_key: null, date_basis: null, date_evidence: fixVal('SF-727ADDAE', 'date_basis'), risk_domains: fixVal('SF-727ADDAE', 'risk_domains'),
      domain_quotes: ['Cyber offence e.g. risks from using AI for discovering or exploiting system vulnerabilities.', 'AI enabling the development and use of weapons of mass destruction.',
        'Persuasion and manipulation e.g. influence operations, disinformation, and erosion of democratic values through AI-driven content.', 'At-scale discrimination e.g. bias and unlawful discrimination enabled by AI systems.'] },
    relaxRequired: ['published_on'],
    handled: {
      published_on: 'applied: published_on emptied (the document states no publication date; the main date is emptied with it, so no date is shown); the required date is waived for this record under the decision',
      date_basis: 'applied: the judges\' explanation written to date_evidence (date_basis is a coded field; emptied, as no date is shown)',
      risk_domains: 'applied: "other" added, with the document\'s words on at-scale discrimination added to domain_quotes' } },
  'SF-819A5446': {
    set: { date_evidence: fixVal('SF-819A5446', 'date_basis') },
    handled: { date_basis: 'applied: the judges\' explanation written to date_evidence (date_basis is a coded field and stays "file_name")' } },
  'GM-4DF938E6': {
    set: { amount_text: fixVal('GM-4DF938E6', 'amount_note') },
    handled: { amount_note: 'applied: written to amount_text (the record type\'s field for the amount as stated)' } },
  'RP-6F3CC0A1': {
    set: { summary: `Original title (Korean): ${fixVal('RP-6F3CC0A1', 'original_title') as string}` },
    handled: { original_title: 'applied: the Korean original title written to the summary (the record type has no original-title field)' } },
};

const canon = (v: unknown) => JSON.stringify(v ?? null);
const isEmpty = (v: unknown) => v == null || v === '' || (Array.isArray(v) && !v.length); void isEmpty;

export interface FixOutcome { field: string; from: string; disposition: string }
export interface Outcome { id: string; dataset: string; line: number; decision: string; before: string; after: string; changed: string[]; fixes: FixOutcome[]; links?: string[]; note?: string }

/** The patch of a publish decision and the disposition of every fix (throws on a fix it cannot place). */
function buildPatch(def: ObservatoryDef, d: Decision, cur: FullRecord) {
  const plan = PLANS[d.id] ?? {};
  const fieldOf = (n: string) => def.fields.find((f) => f.name === n);
  const fields: Record<string, unknown> = { ...(plan.set ?? {}) };
  let otherCountries: string[] | null = null;
  let sources: ObsSource[] | null = null;
  const srcList = () => (sources ??= cur.sources.map((s) => ({ ...s })));
  const fixes: FixOutcome[] = [];
  const out = (f: Fix, disposition: string) => fixes.push({ field: f.field, from: f.from, disposition });
  for (const f of d.fixes) {
    if (plan.handled?.[f.field]) { out(f, plan.handled[f.field]!); continue; }
    const m = /^quotes\[(0|\+)\]\.?(quote)?$/.exec(f.field) ?? (f.field === 'quotes[+]' ? ['', '+'] : null);
    if (f.field === 'more_authors') {
      const n = (cur.authors as string[] | undefined)?.length ?? 0;
      const want = Number(f.value);
      out(f, `already: the author list holds all ${n} names as the source lists them; the listing card shows the first 6 and derives "${Math.max(0, n - 6)} more" from the list${want !== Math.max(0, n - 6) ? ` (the judge's ${want} counted ${n - want} names shown)` : ''}`);
      continue;
    }
    if (f.field === 'authors') {
      const v = f.value as string[]; const curA = (cur.authors as string[]) ?? [];
      // a judge who listed only the six names of the listing card corrected those; the rest of the full list is kept
      const next = v.length === 6 && curA.length > 6 ? [...v, ...curA.slice(6)] : v;
      fields.authors = next;
      out(f, v.length === 6 && curA.length > 6 ? `applied: the spelling of the first six names corrected; the other ${curA.length - 6} names of the full list kept` : 'applied: authors written');
      continue;
    }
    if (f.field === 'other_countries') {
      const v = (f.value as string[]).map((c) => c.toUpperCase());
      otherCountries = v;
      out(f, canon(cur.other_countries ?? []) === canon(v) ? 'already: the record holds these countries' : `applied: other_countries ${v.join(', ')}`);
      continue;
    }
    if (f.field === 'topics') {
      const v = f.value as string[];
      const unknown = v.filter((x) => !TOPIC_INDEX.has(x));
      if (unknown.length) throw new Error(`${d.id}: unknown topic codes ${unknown.join(', ')}`);
      fields.topics = v;
      if (canon(cur.topics) !== canon(v)) fields.topics_basis = 'independent_judges';
      out(f, canon(cur.topics) === canon(v) ? 'already: the record holds these topics' : `applied: topics ${v.join(', ')}; topics_basis "independent_judges" (migration 395)`);
      continue;
    }
    if (m && m[1] === '0') {
      // the record's main quotation: the source_quote field and the first source's stored quote
      const v = String(f.value);
      if (!fieldOf('source_quote')) throw new Error(`${d.id}: ${f.field} without a source_quote field`);
      fields.source_quote = v;
      const s = srcList()[0]; if (!s) throw new Error(`${d.id}: no source`); s.quote = v;
      out(f, 'applied: source_quote and the first source\'s stored quote replaced by the sentence on the page');
      continue;
    }
    if (m && m[1] === '+') {
      // a quotation of the finding added: stored on the publication's own source (DOI), which had none
      const s = srcList()[0]; if (!s) throw new Error(`${d.id}: no source`);
      if (s.quote && s.quote !== f.value) throw new Error(`${d.id}: the first source already has another quote`);
      s.quote = String(f.value);
      out(f, `applied: the quotation stored on the publication's source (${s.url})`);
      continue;
    }
    const fd = fieldOf(f.field);
    if (fd) {
      let v: unknown;
      try { v = cleanValue(fd, f.value); } catch (e) { throw new Error(`${d.id}: ${f.field} = ${canon(f.value).slice(0, 80)} is not a value of the field and has no plan`); }
      if (fd.vocab && fd.kind === 'list') for (const x of v as string[]) if (!(x in fd.vocab)) throw new Error(`${d.id}: ${f.field}: ${x} is not in the vocabulary`);
      if (f.field in fields && canon(fields[f.field]) !== canon(v)) throw new Error(`${d.id}: ${f.field}: planned value differs from the judges' value`);
      fields[f.field] = v;
      out(f, canon(cur[f.field] ?? (Array.isArray(v) ? [] : null)) === canon(v) ? 'already: the record holds this value' : `applied: ${f.field} written`);
      continue;
    }
    throw new Error(`${d.id}: no disposition for the fix "${f.field}"`);
  }
  for (const a of plan.addSources ?? []) if (!srcList().some((s) => s.url.replace(/\/$/, '') === a.url.replace(/\/$/, ''))) srcList().push({ ...a, position: srcList().length } as ObsSource);
  for (const [url, q] of plan.sourceQuote ?? []) { const s = srcList().find((x) => x.url === url); if (!s) throw new Error(`${d.id}: source ${url} not found`); s.quote = q; }
  if (sources && canon(sources) === canon(cur.sources)) sources = null;
  if (otherCountries && canon(otherCountries) === canon(cur.other_countries ?? [])) otherCountries = null;
  for (const k of Object.keys(fields)) if (canon(fields[k] ?? (Array.isArray(fields[k]) ? [] : null)) === canon(cur[k] ?? (Array.isArray(fields[k]) ? [] : null))) delete fields[k];
  return { fields, sources, otherCountries, fixes, plan };
}

async function applyOne(db: Db, d: Decision, dry: boolean): Promise<Outcome> {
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
    if (d.fixes.length) throw new Error(`${d.id}: a reject with fixes`);
    if (before === 'published') throw new Error(`${d.id}: published; a reject would need an unpublish with a reason`);
    let after = before === 'unpublished' || before === 'rejected' ? before : (cur.first_published_at ? 'unpublished' : 'rejected');
    if (!dry) {
      if (before !== 'rejected' && before !== 'unpublished') {
        after = (await rejectByDecision(db, def, d.id, { by: ACTOR, reason: `Rejected by the independent judges (owner decision 17 of 8 Dec 2026; not published, kept): ${d.reason}`, reference: prov })).state;
        await audit({ db }, STAFF, `rejected a candidate of the ${def.plural} observatory (independent judges, owner decision 17; kept, not deleted)`, d.id, { reason: d.reason.slice(0, 1500), line: d.line, basis: d.basis });
      }
      for (const h of holds) if (h.state !== 'rejected') await decideHold(db, h.id, 'rejected', by, `Rejected by the independent judges (${prov}).`);
    }
    return { ...base, after, changed: [], fixes: [], note: d.reason.slice(0, 300) };
  }

  if (before === 'published' && String(cur.approval_decision ?? '').includes('owner decision 17')) return { ...base, after: 'published', changed: [], fixes: d.fixes.map((f) => ({ field: f.field, from: f.from, disposition: 'already: applied by an earlier run' })) };
  if (before !== 'candidate' && before !== 'in_review') throw new Error(`${d.id}: state ${before}; only candidates and records in review are decided here`);
  const { fields, sources, otherCountries, fixes, plan } = buildPatch(def, d, cur);
  // The monthly run-stamp gate (migration 358, fail closed) refuses to publish a collected item that carries no run stamp
  // once its target's first release is closed; only the owner's approval of a monthly update lets it through. This script
  // does not stamp items into a run or write an owner's approval: such a record gets the judges' fixes (a new version) and
  // stays in review, reported as blocked by the gate.
  const gate = await gateVerdict(db, def.dataset, d.id);
  const blocked = gate ? ('run' in gate ? `waits for the owner's approval of monthly update #${gate.run}` : 'collected outside a monthly update (no run stamp) after the first release of this database closed') : null;
  const settle = blocked
    ? `Decided by the independent judges (${prov}): publish, with the fixes applied. Not published: the monthly run-stamp gate refuses it (${blocked}).`
    : `Decided by the independent judges (${prov}): published; not yet reviewed by a person.`;
  if (!String(cur.editor_notes ?? '').includes(settle)) fields.editor_notes = [cur.editor_notes, settle].filter(Boolean).join('\n\n');
  const changed = [...Object.keys(fields).filter((k) => k !== 'editor_notes'), ...(sources ? ['sources'] : []), ...(otherCountries ? ['other_countries'] : [])];
  if (dry) return { ...base, after: blocked ? before : 'published', changed, fixes, links: plan.links?.map((l) => l.target), ...(blocked ? { note: `gate: ${blocked}` } : {}) };

  const note = `Fixes of the independent judges applied (${prov}). ${changed.length ? `Changed: ${changed.join(', ')}.` : 'No field changed: the record already holds the judges\' values.'} ${fixes.map((f) => `${f.field} [${f.from}]: ${f.disposition}`).join('; ')}`.slice(0, 3900);
  if (otherCountries) await db.query(`UPDATE obs_records SET other_countries = $2::text[], updated_at = now() WHERE id = $1`, [d.id, otherCountries]);
  if (Object.keys(fields).length || sources || otherCountries) await applyCheckCorrections(db, def, d.id, { fields, ...(sources ? { sources } : {}) }, ACTOR, note);
  const links = await proposeLinks(db, def, d.id, plan);
  if (blocked) {
    await audit({ db }, STAFF, `applied the fixes of the independent judges to a candidate of the ${def.plural} observatory (decision publish; not published: blocked by the monthly run-stamp gate)`, d.id, { fields: changed, line: d.line, basis: d.basis, gate: blocked, links });
    return { ...base, after: before, changed, fixes, links, note: `gate: ${blocked}` };
  }
  try {
    await publishByOwnerDecision(db, def, d.id, { approver: APPROVER, publisher: PUBLISHER, checkedOn: TODAY,
      relaxRequired: [...(DECISION_RELAXED_REQUIRED[def.dataset] ?? []), ...(plan.relaxRequired ?? [])], relaxItems: DECISION_RELAXED_ITEMS[def.dataset] ?? [],
      reference: `docs/prompts/OWNER-DECISIONS-2026-12-08.md, decision 17 (owner decision 17); ${REL} line ${d.line} (judges A and B, tie-breaker)`,
      note: `Published under owner decision 17 (no human review queue) after the decision of the independent judges: not yet reviewed by a person. ${prov}.` });
  } catch (e) {
    if (e instanceof ObservatoryError) throw new Error(`${d.id}: not published: ${e.code} ${JSON.stringify((e.extra as any)?.open ?? e.extra)}`);
    throw e;
  }
  for (const h of holds) if (h.state !== 'published') await decideHold(db, h.id, 'published', by, `Published under owner decision 17 (${prov}); not yet reviewed by a person.`);
  await audit({ db }, STAFF, `published a candidate of the ${def.plural} observatory (independent judges, owner decision 17; not yet reviewed by a person)`, d.id, { fields: changed, line: d.line, basis: d.basis, links });
  return { ...base, after: 'published', changed, fixes, links };
}

/** The links the judges asked for, proposed both ways (a system step proposes, never confirms, a link). */
async function proposeLinks(db: Db, def: ObservatoryDef, id: string, plan: Plan) {
  const links: string[] = [];
  const actor = { name: ACTOR, kind: 'system' as const };
  for (const l of plan.links ?? []) {
    if (await proposeLink(db, def, id, { target_type: 'obs_records', target_id: l.target, relation: 'RELATES_TO', basis: l.basis, note: l.note }, actor)) links.push(`${id} → ${l.target}`);
    if (await proposeLink(db, observatory(l.targetDataset)!, l.target, { target_type: 'obs_records', target_id: id, relation: 'RELATES_TO', basis: l.basis, note: l.note }, actor)) links.push(`${l.target} → ${id}`);
  }
  return links;
}

/** No private individual's name in any record of the file (fields, sources, claims). */
async function checkNames(db: Db, finals: Decision[]) {
  const hits: string[] = [];
  const names = PRIVATE_NAMES();
  if (!names.length) return hits;
  for (const d of finals) {
    const r = await loadRecord(db, observatory(d.dataset)!, d.id);
    const text = JSON.stringify(r).toLowerCase();
    for (const n of names) if (text.includes(n.toLowerCase())) hits.push(`${d.id}: ${n}`);
  }
  return hits;
}

export async function applyObservatoriesAdjudication(db: Db, o: { log?: (s: string) => void; dry?: boolean } = {}) {
  const log = o.log ?? (() => {});
  const finals = readFinal();
  if (finals.length !== EXPECT.decisions || new Set(finals.map((x) => x.id)).size !== EXPECT.decisions) throw new Error(`expected ${EXPECT.decisions} unique decisions, found ${finals.length}`);
  if (finals.filter((d) => d.decision === 'publish').length !== EXPECT.publish || finals.filter((d) => d.decision === 'reject').length !== EXPECT.reject) throw new Error('publish/reject counts differ from the final file\'s summary');
  const fixCount = finals.reduce((n, d) => n + (d.decision === 'publish' ? d.fixes.length : 0), 0);
  if (fixCount !== EXPECT.fixes) throw new Error(`expected ${EXPECT.fixes} fixes on the published records, found ${fixCount}`);
  const out: Outcome[] = [];
  for (const d of finals) {
    const r = await applyOne(db, d, !!o.dry);
    out.push(r);
    log(`${d.id}: ${d.decision} ${r.before} → ${r.after}${r.changed.length ? ` (${r.changed.join(', ')})` : ''}${r.links?.length ? ` links: ${r.links.join('; ')}` : ''}`);
  }
  // Open possible-duplicate pairs (deduplication engine) with a record of the file. Every record of the file was decided
  // on its own source, re-opened by both judges (the publish test includes "not a duplicate"; the rejects were out of
  // scope, each a different post): pairs whose two records cite different sources are settled 'different'. Pairs with the
  // same source are left open and reported.
  const ids = finals.map((x) => x.id);
  const pairs = (await db.query<{ id: number; left_id: string; right_id: string; dataset: string }>(`SELECT id::int AS id, left_id, right_id, dataset FROM dd_candidates
      WHERE subject_type = 'obs_records' AND state IN ('open','deferred') AND (left_id = ANY($1::text[]) OR right_id = ANY($1::text[])) ORDER BY id`, [ids])).rows;
  const settled: { pair: number; left: string; right: string; decision: string }[] = [];
  const open: string[] = [];
  const srcOf = async (id: string) => new Set((await db.query<{ url: string }>(`SELECT url FROM obs_sources WHERE record_id = $1`, [id])).rows.map((r) => r.url.replace(/\/$/, '')));
  const lineOf = (id: string) => finals.find((x) => x.id === id)?.line;
  for (const p of pairs) {
    const [a, b] = [await srcOf(p.left_id), await srcOf(p.right_id)];
    if (!a.size || !b.size || [...a].some((u) => b.has(u))) { open.push(`${p.left_id}/${p.right_id}`); log(`pair ${p.left_id} / ${p.right_id}: a shared or missing source; left open`); continue; }
    const where = [p.left_id, p.right_id].map((x) => (lineOf(x) ? `${x}: ${REL} line ${lineOf(x)}` : `${x}: already published`)).join('; ');
    const reason = `Different records: each cites a different source page, and the independent judges re-opened each record's own source and decided it separately (owner decision 17 of 8 Dec 2026; ${where}).`;
    if (!o.dry) {
      await decidePair(db, `rec-${p.id}`, { decision: 'different', reason }, { name: ACTOR, staffId: null }, [p.dataset]);
      await audit({ db }, STAFF, 'settled a possible-duplicate pair (different) under owner decision 17', `${p.left_id}/${p.right_id}`, { pair: p.id, reason });
    }
    settled.push({ pair: p.id, left: p.left_id, right: p.right_id, decision: 'different' });
    log(`pair ${p.left_id} / ${p.right_id}: different`);
  }
  const names = await checkNames(db, finals);
  if (names.length) throw new Error(`private names found: ${names.join('; ')}`);
  return { outcomes: out, pairs: settled, pairs_open: open };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const arg = (name: string) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
  const dry = process.argv.includes('--dry');
  const url = arg('--db') ?? process.env.DATABASE_URL;
  if (!url) { console.error('Give the database with --db or DATABASE_URL.'); process.exit(2); }
  const db = await openDb(url);
  try {
    const finals = readFinal();
    const ids = finals.map((x) => x.id);
    const datasets = [...new Set(finals.map((x) => x.dataset))];
    const one = async (sql: string, p: unknown[] = []) => (await db.query<any>(sql, p)).rows;
    const countsOf = async () => ({
      by_dataset: await one(`SELECT dataset, state, count(*)::int AS n FROM obs_records WHERE dataset = ANY($1::text[]) GROUP BY 1, 2 ORDER BY 1, 2`, [datasets]),
      file_records: await one(`SELECT state, count(*)::int AS n FROM obs_records WHERE id = ANY($1::text[]) GROUP BY 1 ORDER BY 1`, [ids]),
      holds_still_held: (await one(`SELECT count(*)::int AS n FROM pub_holds WHERE subject_id = ANY($1::text[]) AND state = 'held'`, [ids]))[0].n,
      open_review_tasks: await one(`SELECT queue, count(*)::int AS n FROM rev_tasks WHERE subject_id = ANY($1::text[]) AND state <> 'resolved' GROUP BY 1`, [ids]),
    });
    if (!dry) { const { migrate } = await import('../src/migrate.js'); const applied = await migrate(db); if (applied.length) console.log(`migrations applied: ${applied.join(', ')}`); }   // migration 395: the topic basis of the judges
    const before = await countsOf();
    const res = await applyObservatoriesAdjudication(db, { log: (s) => console.log(s), dry });
    const after: Record<string, unknown> = {};
    if (!dry) {
      const step = async (name: string, f: () => Promise<unknown>) => { try { after[name] = await f(); } catch (e) { after[name] = { error: (e as Error).message.slice(0, 300) }; } };
      await step('review_tasks', async () => { const { syncReview } = await import('../src/modules/review/sync.js'); await syncReview(db, 'adjudication-apply'); return { ok: true }; });
      await step('search', async () => { const { runSearchSync } = await import('../src/jobs/search-sync.js'); await runSearchSync(db, 'adjudication-apply'); return { ok: true }; });
    }
    const counts = await countsOf();
    const out = res.outcomes;
    const report = { date: TODAY, dry, actor: ACTOR, publisher: PUBLISHER, input: REL, outcomes: out, pairs: res.pairs, pairs_open: res.pairs_open, after, counts_before: before, counts,
      totals: { publish: out.filter((x) => x.decision === 'publish').length, published: out.filter((x) => x.decision === 'publish' && x.after === 'published').length,
        decided_publish_not_published: out.filter((x) => x.decision === 'publish' && x.after !== 'published').map((x) => `${x.id}: ${x.after} (${x.note ?? ''})`),
        reject: out.filter((x) => x.decision === 'reject').length, rejected: out.filter((x) => x.decision === 'reject' && (x.after === 'rejected' || x.after === 'unpublished')).length,
        by_dataset: out.reduce((m: Record<string, number>, x) => { const k = `${x.dataset} ${x.decision}`; m[k] = (m[k] ?? 0) + 1; return m; }, {}),
        fixes: out.reduce((n, x) => n + x.fixes.length, 0), records_changed: out.filter((x) => x.changed.length).length,
        links: out.flatMap((x) => x.links ?? []),
        by_disposition: out.flatMap((x) => x.fixes).reduce((m: Record<string, number>, f) => { const k = f.disposition.split(':')[0]!; m[k] = (m[k] ?? 0) + 1; return m; }, {}) } };
    console.log(JSON.stringify({ totals: report.totals, pairs: res.pairs.length, pairs_open: res.pairs_open, counts_before: before, counts, after }, null, 1));
    if (arg('--report')) fs.writeFileSync(arg('--report')!, JSON.stringify(report, null, 1) + '\n');
  } finally { await db.close?.(); }
}
