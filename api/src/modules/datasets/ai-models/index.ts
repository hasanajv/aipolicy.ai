// AI Models (aipolicy 2.0, WP3.1; docs/OBSERVATORIES.md §2.1): definition, sources, collection. Candidates only; a person publishes.
import type { Db } from '../../../db.js';
import { linkModelSources } from './sources.js';

export { AI_MODELS } from './definition.js';
export { MODELS_COLLECT, collectModels, modelSourcesToCollect, candidatesFromItems as modelCandidatesFromItems } from './collect.js';
export { linkModelSources, MODEL_SOURCES, DEVELOPER_ORGS } from './sources.js';

/** Link the dataset's sources (idempotent). Nothing is collected here: collection runs inside the monthly cycle. */
export async function prepareModels(db: Db) { return { sources: await linkModelSources(db) }; }
