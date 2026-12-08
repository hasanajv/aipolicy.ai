// Commitments Tracker (a dataset inside the Frontier AI & Commitments Observatory; Monday prompt of 7 Dec 2026, Phase 2 B
// with the Phase 10 A status extensions; docs/COMMITMENTS-TRACKER.md; migration 378). Configuration only, on the shared
// observatory scaffold (modules/observatory): vocabularies, fields, the dataset's own checklist items and the review risk.
//
// ONE RECORD = ONE SINGLE PROMISE. The status has two layers: the ASSESSED status (internal: assessed_status and its
// evidence) and the PUBLIC status (status, evidence_*, date_assessed), which the database writes from the assessed one
// (trigger ctr_promise_status) and normalise() mirrors so the scaffold's change list sees it: "not kept" shows as "not yet
// assessed", with no evidence, until the owner accepts it (admin/commitments-tracker.ts). Every status change is kept,
// dated, with its evidence (ctr_status_history). Same rules for every organisation. No AI.
import { defineObservatory } from '../../observatory/registry.js';
import type { CheckItem, FieldDef, FullRecord, VocabMap } from '../../observatory/types.js';

export const NONE_STATED = 'none stated';
export const STATUS: VocabMap = {
  kept: { label: 'Kept', definition: 'A primary source shows that the promise was kept.' },
  partly_kept: { label: 'Partly kept', definition: 'A primary source shows that part of the promise was kept.' },
  not_kept: { label: 'Not kept', definition: 'A primary source shows that the promise was not kept. Shown only after a person has accepted it.' },
  withdrawn: { label: 'Withdrawn', definition: 'The organisation itself withdrew the promise, as a primary source shows.' },
  not_yet_assessed: { label: 'Not yet assessed', definition: 'No evidence has been assessed yet. It does not mean the promise was not kept.' },
  not_yet_due: { label: 'Not yet due', definition: 'The check-by date has not been reached, and there is no evidence yet.' },
  extended: { label: 'Extended', definition: 'The organisation itself announced a later date. Both dates are shown, with the announcement. Extended is never "not kept".' },
};
export const ORG_TYPE: VocabMap = {
  company: { label: 'Company' }, government: { label: 'Government' }, international_group: { label: 'International group', definition: 'A group of governments or organisations acting together, e.g. a summit.' },
};
export const INSTRUMENT_TYPE: VocabMap = {
  voluntary_commitment: { label: 'Voluntary commitment' }, safety_framework: { label: 'Safety framework', definition: 'A developer\'s own published safety framework or policy.' },
  summit_declaration: { label: 'Summit declaration' }, other: { label: 'Other' },
};
export const TOPIC: VocabMap = {
  security_testing: { label: 'Security testing' }, information_sharing: { label: 'Information sharing' }, transparency: { label: 'Transparency' },
  watermarking: { label: 'Watermarking' }, risk_thresholds: { label: 'Risk thresholds' }, incident_reporting: { label: 'Incident reporting' }, other: { label: 'Other' },
};
export const EVIDENCE_TYPE: VocabMap = {
  own_report: { label: 'The organisation\'s own report' }, official_evaluation: { label: 'Official evaluation' }, regulator_finding: { label: 'Regulator\'s finding' },
  official_statement: { label: 'Official statement' }, other: { label: 'Other primary source' },
};
export const CHECK_BY_BASIS: VocabMap = {
  due_date: { label: 'The due date the promise states' },
  report_or_decision_date: { label: 'The date by which the organisation said it would report or decide' },
  none_stated: { label: 'None stated' },
};
export const SOURCE_TYPES: VocabMap = {
  instrument: { label: 'The instrument itself (official page)' }, organisation_document: { label: 'The organisation\'s own document or page' },
  official_evaluation: { label: 'Official evaluation' }, regulator: { label: 'Regulator\'s decision or finding' }, official_record: { label: 'Official record' },
  news: { label: 'News (a lead only, never the source)' }, other: { label: 'Other' },
};
export const OFFICIAL_SOURCE_TYPES = ['instrument', 'organisation_document', 'official_evaluation', 'regulator', 'official_record'];
/** Statuses that need the evidence's address and words (database: ctr_evidence_needed). */
export const EVIDENCED = ['kept', 'partly_kept', 'not_kept', 'withdrawn', 'extended'];
const DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;

const FIELDS: FieldDef[] = [
  { name: 'title', label: 'Title (our neutral words)', kind: 'text', table: 'common', required: true, max: 300, help: 'Organisation — instrument: the promise in a few words. Never a verdict.' },
  { name: 'summary', label: 'Summary', kind: 'longtext', table: 'common', max: 1500, help: 'Not shown publicly; the promise speaks through its fields.' },
  { name: 'country', label: 'Country of the organisation', kind: 'country', table: 'common', filter: true, help: 'ISO code; "INT" for an international group.' },
  { name: 'date_key', label: 'Main date', kind: 'date', table: 'common', help: 'Set from the date of the instrument.' },
  { name: 'organisation_name', label: 'Who made it', kind: 'text', table: 'specific', required: true, max: 300, visibility: 'identity' },
  { name: 'organisation_type', label: 'Kind of organisation', kind: 'enum', table: 'specific', vocab: ORG_TYPE, required: true, filter: true, facet: true },
  { name: 'instrument_name', label: 'Where it was made (instrument)', kind: 'text', table: 'specific', required: true, max: 500, visibility: 'identity' },
  { name: 'instrument_type', label: 'Kind of instrument', kind: 'enum', table: 'specific', vocab: INSTRUMENT_TYPE, required: true, filter: true, facet: true },
  { name: 'instrument_key', label: 'Instrument key', kind: 'text', table: 'specific', public: false, max: 60, help: 'e.g. us_voluntary_2023, seoul_frontier_2024 (the go-live threshold counts these).' },
  { name: 'instrument_item', label: 'Item in the instrument', kind: 'text', table: 'specific', max: 200, help: 'The item\'s number or heading, as the instrument gives it.' },
  { name: 'instrument_date', label: 'Date of the instrument', kind: 'date', table: 'specific', required: true },
  { name: 'instrument_url', label: 'Instrument (official link)', kind: 'url', table: 'specific', required: true, visibility: 'identity' },
  { name: 'promise_quote', label: 'The promise, in its own words', kind: 'longtext', table: 'specific', required: true, max: 3000 },
  { name: 'promise_summary', label: 'In one line (our words)', kind: 'text', table: 'specific', max: 300, help: 'A plain one-line summary, shown marked as ours.' },
  { name: 'topic', label: 'Topic', kind: 'enum', table: 'specific', vocab: TOPIC, required: true, filter: true, facet: true },
  { name: 'due_date', label: 'Due date', kind: 'text', table: 'specific', max: 40, help: 'YYYY, YYYY-MM or YYYY-MM-DD as the promise states it, or "none stated".' },
  { name: 'due_quote', label: 'Words that set the due date', kind: 'longtext', table: 'specific', max: 800 },
  { name: 'check_by_date', label: 'Check-by date', kind: 'date', table: 'specific', help: 'The due date if stated; else the date by which the organisation said it would report or decide; else empty ("none stated").' },
  { name: 'check_by_basis', label: 'What the check-by date is', kind: 'enum', table: 'specific', vocab: CHECK_BY_BASIS },
  { name: 'check_by_quote', label: 'Words that set the check-by date', kind: 'longtext', table: 'specific', max: 800 },
  { name: 'what_would_show_kept', label: 'What would show it was kept', kind: 'text', table: 'specific', max: 500, help: 'One line, quoting the promise where possible.' },
  // the status as assessed (internal)
  { name: 'assessed_status', label: 'Status as assessed (internal)', kind: 'enum', table: 'specific', public: false, vocab: STATUS, required: true, filter: true,
    help: '"Not kept" needs a primary source that shows it and is shown publicly only after the owner accepts it. With no evidence: "not yet assessed".' },
  { name: 'assessed_evidence_url', label: 'Evidence (address, internal)', kind: 'url', table: 'specific', public: false },
  { name: 'assessed_evidence_quote', label: 'Evidence, in its words (internal)', kind: 'longtext', table: 'specific', public: false, max: 2000 },
  { name: 'assessed_evidence_type', label: 'Kind of evidence (internal)', kind: 'enum', table: 'specific', public: false, vocab: EVIDENCE_TYPE },
  { name: 'assessed_evidence_date', label: 'Date of the evidence (internal)', kind: 'date', table: 'specific', public: false },
  { name: 'assessed_on', label: 'Date assessed (internal)', kind: 'date', table: 'specific', public: false },
  // the status as shown (written by the database from the assessed one)
  { name: 'status', label: 'Status (shown publicly; set automatically)', kind: 'enum', table: 'specific', vocab: STATUS, filter: true, facet: true, visibility: 'identity',
    help: 'Set by the database from the assessed status: "not kept" shows as "not yet assessed" until the owner accepts it.' },
  { name: 'evidence_url', label: 'Evidence (shown; set automatically)', kind: 'url', table: 'specific' },
  { name: 'evidence_quote', label: 'Evidence, in its words (shown; set automatically)', kind: 'longtext', table: 'specific', max: 2000 },
  { name: 'evidence_type', label: 'Kind of evidence (shown; set automatically)', kind: 'enum', table: 'specific', vocab: EVIDENCE_TYPE },
  { name: 'evidence_date', label: 'Date of the evidence (shown; set automatically)', kind: 'date', table: 'specific' },
  { name: 'date_assessed', label: 'Date assessed (shown; set automatically)', kind: 'date', table: 'specific' },
  // extended
  { name: 'extended_to', label: 'Later date announced', kind: 'date', table: 'specific' },
  { name: 'extension_url', label: 'The announcement (address)', kind: 'url', table: 'specific' },
  { name: 'extension_quote', label: 'The announcement, in its words', kind: 'longtext', table: 'specific', max: 1200 },
  // disputes
  { name: 'disputed', label: 'Disputed', kind: 'enum', table: 'specific', vocab: { yes: { label: 'Disputed', definition: 'The status is disputed; the organisation\'s own position is shown.' }, no: { label: 'Not disputed' } } },
  { name: 'organisation_position', label: 'The organisation\'s position', kind: 'longtext', table: 'specific', max: 2000 },
  { name: 'organisation_position_url', label: 'The organisation\'s position (address)', kind: 'url', table: 'specific' },
  { name: 'date_retrieved', label: 'Date retrieved', kind: 'date', table: 'specific' },
  { name: 'check_status', label: 'Independent check', kind: 'enum', table: 'specific', public: false, vocab: { passed: { label: 'Passed' }, uncertain: { label: 'Uncertain' }, failed: { label: 'Failed' } } },
  { name: 'check_notes', label: 'Notes of the check', kind: 'longtext', table: 'specific', public: false, max: 4000 },
  { name: 'held_reason', label: 'Why it is held', kind: 'longtext', table: 'specific', public: false, max: 2000 },
  { name: 'research_notes', label: 'Research notes', kind: 'longtext', table: 'specific', public: false, max: 4000 },
  { name: 'research_id', label: 'Research line', kind: 'text', table: 'specific', public: false, max: 120 },
];

const filled = (v: unknown) => typeof v === 'string' ? v.trim() !== '' && v.trim().toLowerCase() !== NONE_STATED : v != null;

/** The public layer, as the database writes it (trigger ctr_promise_status): "not kept" without the owner's acceptance is
 *  shown as "not yet assessed", with no evidence and no date. */
export function shownStatus(r: Record<string, any>): Record<string, unknown> {
  const s = r.assessed_status ?? 'not_yet_assessed';
  const masked = s === 'not_kept' && !r.not_kept_accepted_at;
  if (masked || s === 'not_yet_assessed') return { status: 'not_yet_assessed', evidence_url: null, evidence_quote: null, evidence_type: null, evidence_date: null, date_assessed: masked ? null : r.assessed_on ?? null };
  return { status: s, evidence_url: r.assessed_evidence_url ?? null, evidence_quote: r.assessed_evidence_quote ?? null, evidence_type: r.assessed_evidence_type ?? null,
    evidence_date: r.assessed_evidence_date ?? null, date_assessed: r.assessed_on ?? null };
}

/** Review risk (the owner's queue is sorted by it): high = a "not kept" waiting for the owner, held, the check not passed,
 *  or disputed; medium = a status without a date assessed, or a promise past its check-by date still not assessed; low otherwise. */
export function reviewRisk(r: Record<string, any>, today = new Date().toISOString().slice(0, 10)): { level: 'high' | 'medium' | 'low'; rank: number; reasons: string[] } {
  const high: string[] = [], medium: string[] = [];
  if (r.assessed_status === 'not_kept' && !r.not_kept_accepted_at) high.push('"not kept" not yet accepted: for the independent judges (shown as "not yet assessed")');
  if (r.held_reason) high.push(`held: ${String(r.held_reason).slice(0, 200)}`);
  if (r.check_status && r.check_status !== 'passed') high.push(`independent check: ${r.check_status}`);
  if (!r.check_status) high.push('independent check not recorded');
  if (r.disputed === 'yes') high.push('disputed');
  if (EVIDENCED.includes(r.assessed_status) && !r.assessed_on) medium.push('status without a date assessed');
  if (r.check_by_date && String(r.check_by_date) < today && ['not_yet_assessed', 'not_yet_due'].includes(r.assessed_status)) medium.push('past its check-by date, not yet assessed');
  const level = high.length ? 'high' : medium.length ? 'medium' : 'low';
  return { level, rank: level === 'high' ? 0 : level === 'medium' ? 1 : 2, reasons: [...high, ...medium] };
}

function checklist(r: FullRecord): CheckItem[] {
  const items: CheckItem[] = [];
  const promise = filled(r.promise_quote) && filled(r.instrument_url) && filled(r.instrument_name);
  items.push({ id: 'promise', ok: promise, blocking: true, text: promise ? 'The promise is quoted, with its instrument and official link' : 'The promise needs its own words, the instrument and its official link' });
  const dates = [r.instrument_date, r.check_by_date, r.assessed_on, r.assessed_evidence_date, r.extended_to].every((d) => !d || DATE.test(String(d)))
    && (!r.due_date || DATE.test(String(r.due_date)) || String(r.due_date).trim().toLowerCase() === NONE_STATED);
  items.push({ id: 'dates', ok: dates, blocking: true, text: 'Dates read YYYY, YYYY-MM or YYYY-MM-DD; a due date not stated reads "none stated"' });
  const ev = !EVIDENCED.includes(r.assessed_status) || (filled(r.assessed_evidence_url) && filled(r.assessed_evidence_quote));
  items.push({ id: 'evidence', ok: ev, blocking: true, text: ev ? 'The status has its evidence (or none is needed)' : 'This status needs the evidence\'s address and words; with no evidence the status is "not yet assessed"' });
  if (r.assessed_status === 'extended') items.push({ id: 'extended', ok: !!r.extended_to && filled(r.extension_url), blocking: true, text: '"Extended" needs the later date and the organisation\'s own announcement' });
  if (r.assessed_status === 'not_kept') items.push({ id: 'not_kept', ok: !!r.not_kept_accepted_at, warn: true, text: r.not_kept_accepted_at ? '"Not kept" was accepted by the owner' : '"Not kept" not yet accepted (the independent judges decide, owner decision 17): shown as "not yet assessed" until then' });
  if (r.disputed === 'yes') items.push({ id: 'disputed', ok: filled(r.organisation_position), warn: true, text: 'A disputed status shows the organisation\'s own position' });
  if (r.check_status && r.check_status !== 'passed') items.push({ id: 'check', ok: false, warn: true, text: `The independent check was not passed (${r.check_status}): the promise is held for the owner` });
  if (r.held_reason) items.push({ id: 'held', ok: false, warn: true, text: `Held for the owner: ${String(r.held_reason).slice(0, 300)}` });
  items.push({ id: 'same_rules', ok: true, text: 'Same rules for every organisation.' });
  return items;
}

function normalise(r: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  if ('assessed_status' in r || 'assessed_evidence_url' in r || 'assessed_on' in r) Object.assign(out, shownStatus(r));
  if (r.instrument_date) out.date_key = r.instrument_date;
  return out;
}

export const COMMITMENTS_TRACKER = defineObservatory({
  dataset: 'commitments-tracker', recordType: 'ctr_promises', prefix: 'CT', label: 'Promise', plural: 'Commitments Tracker', apiPath: '/v1/commitments-tracker', slug: 'commitments-tracker', area: 'observatories',
  fields: FIELDS, sourceTypes: SOURCE_TYPES, officialSourceTypes: OFFICIAL_SOURCE_TYPES, statusField: 'status', publicSummary: false,
  checklist, normalise,
  searchText: (r) => [r.organisation_name, r.instrument_name, r.instrument_item, r.promise_quote, r.promise_summary].filter(Boolean).join(' '),
  card: (r) => ({ organisation: r.organisation_name ?? null, organisation_type: r.organisation_type ?? null, instrument: r.instrument_name ?? null, topic: r.topic ?? null,
    status: r.status ?? null, status_label: STATUS[r.status]?.label ?? null, check_by_date: r.check_by_date ?? null }),
  keywords: ['commitment', 'commit', 'pledge', 'promise', 'safety framework', 'voluntary commitments', 'declaration'],
  staleAfterDays: 183,
  sorts: { organisation: 'lower(x.organisation_name)', instrument_date: 'x.instrument_date', check_by: 'x.check_by_date', assessed: 'x.date_assessed' },
  methodology: {
    wording: 'approved',   // decision P (owner, 2 Dec 2026): published for this job, listed in docs/WORDING-PACK-MONDAY.md for review
    rules: [
      { id: 'one_promise', text: 'One record is one single promise of one organisation, in one instrument, quoted in its own words.' },
      { id: 'sources', text: 'Every promise links to the official text of its instrument. The status rests on primary sources only: the organisation\'s own reports, official evaluations and regulators\' findings. Other trackers and news are leads only, never the source.' },
      { id: 'status', text: '"Not kept" needs a primary source that shows it, never an inference, and is shown only after a person has accepted it; until then the promise shows "not yet assessed". With no evidence, the status is "not yet assessed". "Extended" is never "not kept".' },
      { id: 'history', text: 'Every change of status is kept, dated, with its evidence.' },
      { id: 'disputes', text: 'A disputed status is marked as disputed, with the organisation\'s own position.' },
      { id: 'review', text: 'A promise is published after an independent check against its sources. Until a person has reviewed it, it is labelled as not yet reviewed by a person.' },
      { id: 'same_rules', text: 'Our research tools include Claude, made by Anthropic, one of the companies we track. Anthropic\'s records follow the same rules as every other company\'s, and the independent check reads every Anthropic record, not a sample.' },
    ],
    limitations: ['Not every promise of every organisation is recorded.', 'A status says what public primary sources show on the date assessed.'],
  },
});
