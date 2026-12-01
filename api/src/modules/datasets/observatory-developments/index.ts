// Field Developments (docs/OBSERVATORIES.md §0–§2): definition, sources, the curated conference list, collection.
// Candidates only; a person publishes.
import type { Db } from '../../../db.js';
import { linkDevelopmentSources } from './sources.js';

export { OBSERVATORY_DEVELOPMENTS, DEVELOPMENT_KINDS, EVIDENCE_STATUS } from './definition.js';
export { DEVELOPMENTS_COLLECT, collectDevelopments, developmentSourcesToCollect, candidatesFromItems as developmentCandidatesFromItems, COMPUTE_RULE, CONFERENCE_SOURCE } from './collect.js';
export { linkDevelopmentSources, DEVELOPMENT_SOURCES } from './sources.js';
export { CONFERENCES, pageText } from './conferences.js';

/** Link the dataset's sources (idempotent). Nothing is collected here: collection runs inside the monthly cycle. */
export async function prepareDevelopments(db: Db) { return { sources: await linkDevelopmentSources(db) }; }
