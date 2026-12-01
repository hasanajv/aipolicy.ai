// Field Developments (dataset 'observatory-developments'; owner decision of 1 Dec 2026: observatories are products, not databases; docs/OBSERVATORIES.md
// §0–§2; migration 310). The generic item of every observatory: a DATED DEVELOPMENT in its field — what happened, when,
// who did it, the source that reports it and the source's own words. It feeds "What's new this month" and the event
// trackers of the tracker registry (modules/observatories/trackers). Built on the shared scaffold, so a development has
// sources, claims, versions, verification dimensions, review before publication, the monthly gate and search like any
// record. This file is configuration.
//
// THE RULES (also enforced by the database, migration 310):
//   * Every development carries its source address and the source's EXACT words (obd_quoted); nothing is paraphrased
//     into the quote, and our own title never ranks or praises (obd_never_ranks).
//   * The evidence status says how the source knows (announced by the actor itself, an official record, reported by a
//     third party, scheduled by its organiser). An announcement is not a verified fact.
//   * Collectors create CANDIDATES only; a person publishes (obs_published_by_a_person). Public wording is DRAFT.
import { defineObservatory } from '../../observatory/registry.js';
import type { CheckItem, FieldDef, FullRecord, VocabMap } from '../../observatory/types.js';
import { CHECKED_BEFORE_PUBLICATION } from '../review-basis.js';

export const OBSERVATORY_KEYS = ['frontier-ai', 'ai-safety', 'ai-risk', 'ai-geopolitics', 'ai-socioeconomic', 'ai-research'] as const;
export const OBSERVATORY_VOCAB: VocabMap = {
  'frontier-ai': { label: 'Frontier AI & Models' }, 'ai-safety': { label: 'AI Safety & Alignment' }, 'ai-risk': { label: 'AI Risk Intelligence' },
  'ai-geopolitics': { label: 'AI Geopolitics & Strategy' }, 'ai-socioeconomic': { label: 'AI Socioeconomic Impact' }, 'ai-research': { label: 'AI Research Intelligence' },
};
/** DRAFT labels and definitions (codebook). */
export const DEVELOPMENT_KINDS: VocabMap = {
  model_release: { label: 'Model release', definition: 'A developer announces or publishes an AI model or a new version of one.' },
  compute_infrastructure: { label: 'Compute & infrastructure', definition: 'An announcement about chips, accelerators, data centres, supercomputers, compute capacity or the energy for them.' },
  research_milestone: { label: 'Research milestone', definition: 'A publication or result its authors present as a new method or finding (as they state it).' },
  conference: { label: 'Conference', definition: 'A scheduled scientific or policy conference, with the dates and place its organiser states.' },
  framework_or_policy: { label: 'Framework or policy', definition: 'A safety framework, policy, guideline or commitment published by a developer or a public body.' },
  evaluation: { label: 'Evaluation', definition: 'A published evaluation or test of an AI system (by its developer or a third party).' },
  strategy_or_investment: { label: 'Strategy or investment', definition: 'A national strategy, a public programme or a stated investment.' },
  incident: { label: 'Incident', definition: 'A reported harm or failure involving an AI system (as its source reports it).' },
  statistic: { label: 'Statistic', definition: 'A new official statistic or survey result.' },
  other: { label: 'Other' },
};
export const EVIDENCE_STATUS: VocabMap = {
  announced_by_actor: { label: 'Announced by the actor', definition: 'The organisation that did it says so itself (its newsroom, blog or official account). Not independently verified.' },
  official_record: { label: 'Official record', definition: 'A public body\'s own record (a register, a gazette, an official decision).' },
  reported_by_third_party: { label: 'Reported by a third party', definition: 'Reported by a source other than the actor (press, research, an evaluator).' },
  scheduled_by_organiser: { label: 'Scheduled by its organiser', definition: 'An upcoming event as its organiser\'s official page states it; dates can change.' },
};
export const SOURCE_TYPES: VocabMap = {
  actor_announcement: { label: 'Announcement by the actor (newsroom, blog)' }, official_page: { label: 'Official page of the organiser or body' },
  official_record: { label: 'Official record (register, gazette, decision)' }, press: { label: 'Press' }, research: { label: 'Research publication' }, other: { label: 'Other' },
};
export const OFFICIAL_SOURCE_TYPES = ['actor_announcement', 'official_page', 'official_record'];

const FIELDS: FieldDef[] = [
  { name: 'title', label: 'Title (our neutral words)', kind: 'text', table: 'common', required: true, max: 300, help: 'What happened, neutrally, e.g. "NVIDIA — compute and infrastructure announcement (2026-11-18)". Never a ranking or praise; the source\'s words go in the quote.' },
  { name: 'summary', label: 'Summary (our words, optional)', kind: 'longtext', table: 'common', max: 1500 },
  { name: 'country', label: 'Country', kind: 'country', table: 'common', filter: true },
  { name: 'date_key', label: 'Main date', kind: 'date', table: 'common', help: 'Set from the event date.' },
  { name: 'observatory', label: 'Observatory', kind: 'enum', table: 'specific', vocab: OBSERVATORY_VOCAB, required: true, filter: true, facet: true, visibility: 'identity' },
  { name: 'kind', label: 'Kind of development', kind: 'enum', table: 'specific', vocab: DEVELOPMENT_KINDS, required: true, filter: true, facet: true, visibility: 'identity' },
  { name: 'actors', label: 'Actors (as the source names them)', kind: 'list', table: 'specific' },
  { name: 'actor_entity_id', label: 'Main actor (entity)', kind: 'entity', table: 'specific', entity: { role: 'actor', types: ['CO', 'ORG', 'RINST', 'INST', 'IO', 'GOV', 'AUTH'], nameField: 'actors' } },
  { name: 'event_date', label: 'Date of the event', kind: 'date', table: 'specific', required: true, help: 'YYYY, YYYY-MM or YYYY-MM-DD, as the source gives it (for an announcement: the date of the post).' },
  { name: 'end_date', label: 'End date (a conference)', kind: 'date', table: 'specific' },
  { name: 'location', label: 'Place (as stated)', kind: 'text', table: 'specific', max: 300 },
  { name: 'source_url', label: 'Source', kind: 'url', table: 'specific', required: true, visibility: 'identity' },
  { name: 'source_publisher', label: 'Publisher of the source', kind: 'text', table: 'specific', max: 300 },
  { name: 'source_quote', label: 'The source\'s own words', kind: 'longtext', table: 'specific', required: true, max: 1200, help: 'Exactly as the source writes it: a title, a sentence, a dates line. Never rewritten.' },
  { name: 'evidence_status', label: 'Evidence status', kind: 'enum', table: 'specific', vocab: EVIDENCE_STATUS, required: true, filter: true, facet: true },
  { name: 'official_url', label: 'Official page', kind: 'url', table: 'specific' },
  { name: 'selection_basis', label: 'Selection basis (internal)', kind: 'text', table: 'specific', public: false },
];

const DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
function checklist(r: FullRecord): CheckItem[] {
  return [
    { id: 'quote', ok: !!(r.source_quote ?? '').trim() && !!(r.source_url ?? '').trim(), blocking: true, text: 'The development has its source address and the source\'s own words' },
    { id: 'date_form', ok: !r.event_date || DATE.test(r.event_date), blocking: true, text: 'The date reads YYYY, YYYY-MM or YYYY-MM-DD, as the source gives it' },
    { id: 'kind_known', ok: !r.kind || r.kind in DEVELOPMENT_KINDS, blocking: true, text: 'The kind uses the codebook' },
    { id: 'quote_checked', ok: true, warn: true, text: 'Open the source and check that the quoted words are there, unchanged' },
    ...(r.evidence_status === 'announced_by_actor' ? [{ id: 'announced', ok: true, text: 'Shown publicly as "announced by the actor; not independently verified".' }] : []),
    ...(r.kind === 'conference' ? [{ id: 'conference_dates', ok: !!r.end_date || !!r.event_date, text: 'Dates and place as the organiser\'s official page states them; dates can change.' }] : []),
  ];
}

function normalise(r: Record<string, any>): Record<string, any> {
  return r.event_date ? { date_key: r.event_date } : {};
}

export const OBSERVATORY_DEVELOPMENTS = defineObservatory({
  publicSummary: false,   // a tracker record type: its rows show the coded fields and the source's words, never a summary
  dataset: 'observatory-developments', recordType: 'obd_developments', prefix: 'OD', label: 'Development', plural: 'Field Developments', apiPath: '/v1/observatory-developments',
  slug: 'observatory-developments', area: 'observatories',
  fields: FIELDS, sourceTypes: SOURCE_TYPES, officialSourceTypes: OFFICIAL_SOURCE_TYPES, statusField: 'evidence_status', checklist, normalise,
  searchText: (r) => [...(r.actors ?? []), r.source_publisher, r.location, r.source_quote].filter(Boolean).join(' '),
  card: (r) => ({ observatory: r.observatory ?? null, kind: r.kind ?? null, kind_label: DEVELOPMENT_KINDS[r.kind]?.label ?? null, event_date: r.event_date ?? null, actors: r.actors ?? [],
    evidence_status: r.evidence_status ?? null }),
  keywords: ['data center', 'datacenter', 'supercomputer', 'GPU', 'compute', 'infrastructure', 'conference'],
  staleAfterDays: 365,
  sorts: { date: 'x.event_date', kind: 'x.kind' },
  methodology: {
    wording: 'draft',
    rules: [
      { id: 'quoted', text: 'DRAFT — Every development carries the source that reports it and the source\'s own words, unchanged. Our title is neutral and never ranks.' },
      { id: 'evidence', text: 'DRAFT — The evidence status says how the source knows: announced by the actor itself, an official record, reported by a third party, or scheduled by its organiser. An announcement is not independently verified.' },
      { id: 'rules', text: `DRAFT — Candidates are found by written rules over registered free sources (no AI in the collection); ${CHECKED_BEFORE_PUBLICATION}.` },
    ],
    limitations: ['DRAFT — Not a complete record of a field: it holds what the registered sources report and the written rules select.'],
  },
});
