// Research Publications (aipolicy 2.0, Phase 3, WP3.1; docs/OBSERVATORIES.md §2.2; migration 290) — the second record type
// the intelligence observatories need. Built on the shared scaffold. Configuration only.
//
// THE RULES (Part VIII "preserve bibliographic metadata", "avoid fabricated citations"; enforced by migration 290):
//   * Bibliographic metadata is kept AS PUBLISHED: the title as published (the record's title), authors in the published
//     order, affiliations as given, venue, date, DOI / arXiv / OpenAlex identifiers. At least one identifier or the landing
//     address (rp_identified). Nothing is completed from memory or by AI.
//   * The abstract is the published abstract, never rewritten, and only where its licence allows reuse — with its source
//     and licence (rp_abstract_with_source).
//   * Topics are assigned by the source's own category, by a written keyword rule (modules/observatories/taxonomy.ts) or by
//     a person, and the record says which (rp_topics_with_basis). Inclusion is not a judgement of quality.
//   * A preprint is not peer-reviewed: the publication type says what the source states.
import { defineObservatory } from '../../observatory/registry.js';
import type { CheckItem, FieldDef, FullRecord, VocabMap } from '../../observatory/types.js';
import { TOPIC_INDEX } from '../../observatories/taxonomy.js';
import { FIRST_RELEASE_BASIS } from '../review-basis.js';

export const PUBLICATION_TYPES: VocabMap = {
  preprint: { label: 'Preprint', definition: 'Posted to a preprint repository (e.g. arXiv). Not peer-reviewed as such.' },
  journal_article: { label: 'Journal article', definition: 'Published in a journal, as its index states.' },
  conference_paper: { label: 'Conference paper', definition: 'Published in conference proceedings, as its index states.' },
  report: { label: 'Report', definition: 'A report of an institute, a public body or an organisation.' },
  working_paper: { label: 'Working paper' }, book_chapter: { label: 'Book or chapter' }, other: { label: 'Other' },
};
export const TOPICS_BASIS: VocabMap = {
  source_category: { label: 'The source\'s own category' }, keyword_rule: { label: 'Written keyword rule (no AI)' }, person: { label: 'A person' },
  // owner decision 17 of 8 Dec 2026 (migration 395): topics corrected by the independent judges, not by a person
  independent_judges: { label: 'Independent judges (not reviewed by a person)' },
};
export const OPEN_ACCESS: VocabMap = { yes: { label: 'Open access (as its index states)' }, no: { label: 'Not open access' }, not_stated: { label: 'Not stated' } };
export const SOURCE_TYPES: VocabMap = {
  repository_record: { label: 'Repository record (e.g. the arXiv abstract page)' }, publisher_record: { label: 'Publisher\'s record (DOI landing page)' },
  bibliographic_index: { label: 'Bibliographic index (e.g. OpenAlex)' }, institution_page: { label: 'Page of the publishing institution' }, other: { label: 'Other' },
};
/** The record of the publication itself (its repository or publisher record) is the authoritative source of its metadata. */
export const OFFICIAL_SOURCE_TYPES = ['repository_record', 'publisher_record', 'institution_page'];

const FIELDS: FieldDef[] = [
  { name: 'title', label: 'Title (as published)', kind: 'text', table: 'common', required: true, max: 600 },
  { name: 'summary', label: 'Note (our words, optional)', kind: 'longtext', table: 'common', max: 2000, help: 'Optional. The abstract is the published one, below.' },
  { name: 'country', label: 'Country (of the first affiliation, where stated)', kind: 'country', table: 'common', filter: true },
  { name: 'date_key', label: 'Main date', kind: 'date', table: 'common', help: 'Set from the publication date.' },
  { name: 'authors', label: 'Authors (in the published order)', kind: 'list', table: 'specific', required: true },
  { name: 'affiliations', label: 'Affiliations (as given)', kind: 'list', table: 'specific' },
  { name: 'institution_entity_ids', label: 'Institutions (entities)', kind: 'list', table: 'specific', public: false },
  { name: 'venue', label: 'Venue', kind: 'text', table: 'specific', max: 400 },
  { name: 'publication_type', label: 'Type of publication', kind: 'enum', table: 'specific', vocab: PUBLICATION_TYPES, required: true, filter: true, facet: true },
  { name: 'published_on', label: 'Published', kind: 'date', table: 'specific', required: true },
  { name: 'doi', label: 'DOI', kind: 'text', table: 'specific', max: 300, visibility: 'identity' },
  { name: 'arxiv_id', label: 'arXiv identifier', kind: 'text', table: 'specific', max: 60, visibility: 'identity' },
  { name: 'openalex_id', label: 'OpenAlex identifier', kind: 'text', table: 'specific', max: 30, visibility: 'identity' },
  { name: 'landing_url', label: 'Address of the publication', kind: 'url', table: 'specific', visibility: 'identity' },
  { name: 'abstract', label: 'Abstract (as published)', kind: 'longtext', table: 'specific', max: 12000 },
  { name: 'abstract_source_url', label: 'Source of the abstract', kind: 'url', table: 'specific' },
  { name: 'abstract_licence', label: 'Licence of the abstract', kind: 'text', table: 'specific', max: 200 },
  { name: 'source_categories', label: 'Subject categories (the source\'s own)', kind: 'list', table: 'specific' },
  { name: 'topics', label: 'Topics (observatories)', kind: 'list', table: 'specific', help: 'Topic codes of the observatories\' taxonomy (docs/OBSERVATORIES.md §3).' },
  { name: 'topics_basis', label: 'Topics assigned by', kind: 'enum', table: 'specific', vocab: TOPICS_BASIS, filter: true },
  { name: 'open_access', label: 'Open access', kind: 'enum', table: 'specific', vocab: OPEN_ACCESS, filter: true, facet: true },
  { name: 'language', label: 'Language', kind: 'text', table: 'specific', max: 20 },
  { name: 'selection_basis', label: 'Selection basis (internal)', kind: 'text', table: 'specific', public: false },
];

function checklist(r: FullRecord): CheckItem[] {
  const unknown = (r.topics ?? []).filter((x: string) => !TOPIC_INDEX.has(x));
  const items: CheckItem[] = [
    { id: 'identified', ok: !!(r.doi || r.arxiv_id || r.openalex_id || r.landing_url), blocking: true, text: 'The publication has a DOI, an arXiv or OpenAlex identifier, or its address' },
    { id: 'topics_known', ok: unknown.length === 0, blocking: true, text: unknown.length ? `Unknown topic codes: ${unknown.join(', ')}` : 'Topics use the observatories\' taxonomy' },
    { id: 'authors_as_published', ok: true, warn: false, text: 'Authors are listed in the published order, as the source gives them' },
  ];
  if (r.publication_type === 'preprint') items.push({ id: 'preprint', ok: true, text: 'Shown publicly with the note: "Preprint: not peer-reviewed as such."' });
  if (r.abstract && !r.abstract_licence) items.push({ id: 'abstract_licence', ok: false, blocking: true, text: 'The abstract has no licence recorded' });
  return items;
}

function normalise(r: Record<string, any>): Record<string, any> {
  return r.published_on ? { date_key: r.published_on } : {};
}

export const RESEARCH_PUBLICATIONS = defineObservatory({
  dataset: 'research-publications', recordType: 'rp_publications', prefix: 'RP', label: 'Research publication', plural: 'Research Publications', apiPath: '/v1/research-publications',
  slug: 'research-publications', area: 'observatories',
  fields: FIELDS, sourceTypes: SOURCE_TYPES, officialSourceTypes: OFFICIAL_SOURCE_TYPES, statusField: 'publication_type', checklist, normalise,
  searchText: (r) => [...(r.authors ?? []), ...(r.affiliations ?? []), r.venue, r.doi, r.arxiv_id, ...(r.source_categories ?? []), r.abstract?.slice(0, 4000)].filter(Boolean).join(' '),
  card: (r) => ({ authors: (r.authors ?? []).slice(0, 6), more_authors: Math.max(0, (r.authors ?? []).length - 6), venue: r.venue ?? null, published_on: r.published_on ?? null,
    publication_type: r.publication_type ?? null, doi: r.doi ?? null, arxiv_id: r.arxiv_id ?? null, topics: r.topics ?? [] }),
  keywords: ['artificial intelligence', 'machine learning', 'language model', 'AI'],
  staleAfterDays: 3650,
  sorts: { published: 'x.published_on', venue: 'lower(x.venue)' },
  // The linking contract of the observatories (1 Dec 2026): every count of the AI Research and AI Safety observatories opens
  // this database with the same filter — topics (any of a comma list), institution (its name, matched by ROR entity),
  // from/to (months of publication, YYYY-MM; a year-only date is in no month, as in the observatory's monthly charts). type → publication_type is mapped by the page.
  queryFilters: [
    { name: 'topics', label: 'Topic', list: true, pattern: /^[a-z][a-z0-9_]{1,60}$/, sql: (ph) => `${ph} = ANY(x.topics)` },
    { name: 'institution', label: 'Institution', pattern: /^[^\u0000-\u001f]{2,200}$/, sql: (ph) => `EXISTS (SELECT 1 FROM ent_entities e WHERE e.id = ANY(x.institution_entity_ids) AND e.status <> 'rejected' AND e.name = ${ph})` },
    { name: 'from', label: 'From (month)', pattern: /^\d{4}-(0[1-9]|1[0-2])$/, sql: (ph) => `(length(x.published_on) >= 7 AND left(x.published_on, 7) >= ${ph})` },
    { name: 'to', label: 'To (month)', pattern: /^\d{4}-(0[1-9]|1[0-2])$/, sql: (ph) => `(length(x.published_on) >= 7 AND left(x.published_on, 7) <= ${ph})` },
  ],
  methodology: {
    wording: 'draft',
    rules: [
      { id: 'as_published', text: 'DRAFT — Bibliographic metadata is kept as published: title, authors in the published order, affiliations, venue, date and identifiers (DOI, arXiv, OpenAlex). Nothing is completed from memory or by AI.' },
      { id: 'abstract', text: 'DRAFT — The abstract is the published abstract, unchanged, and is shown only where its licence allows reuse.' },
      { id: 'topics', text: 'DRAFT — Topics are assigned by the source\'s own category, by written keyword rules or by a person; each record says which.' },
      { id: 'inclusion', text: 'DRAFT — Inclusion rule (AI-policy relevance v2, relevance.ts): a paper in English that names AI in its title or abstract and is about AI policy — a policy term in its title, or at least two different policy terms in the abstract of a paper whose title names AI. Words with technical meanings (risk, bias, policy, safety, transparent, explainable) do not count on their own. Papers in other languages wait for a person.' },
      { id: 'not_quality', text: 'DRAFT — Inclusion follows written topic queries and the relevance rule. It is not a judgement of a publication\'s quality or importance, and a preprint is not peer-reviewed.' },
      { id: 'review', text: FIRST_RELEASE_BASIS },
    ],
    limitations: ['DRAFT — Not a complete bibliography: it holds publications found through the registered free sources by written topic queries.', 'DRAFT — The keyword rules are written in English; papers in other languages are not admitted by rule.'],
  },
});
