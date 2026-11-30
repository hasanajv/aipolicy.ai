// Research Publications (aipolicy 2.0, WP3.1; docs/OBSERVATORIES.md §2.2): definition, sources, connectors, collection.
// Candidates only; a person publishes.
import type { Db } from '../../../db.js';
import { linkPublicationSources } from './sources.js';

export { RESEARCH_PUBLICATIONS } from './definition.js';
export { PUBLICATIONS_COLLECT, collectPublications, publicationSourcesToCollect, candidatesFromItems as publicationCandidatesFromItems } from './collect.js';
export { linkPublicationSources, PUBLICATION_SOURCES, OPENALEX_QUERIES } from './sources.js';
export { fromOpenAlex, fromArxivFeed, abstractFromIndex } from './connectors.js';

/** Link the dataset's sources (idempotent). Nothing is collected here: collection runs inside the monthly cycle. */
export async function preparePublications(db: Db) { return { sources: await linkPublicationSources(db) }; }
