// The AI Socioeconomic Impact Observatory's record types and collection (docs/OBSERVATORIES.md §30). Candidates only; a person publishes.
import type { Db } from '../../../db.js';
import { linkSocioSources } from './sources.js';

export { SOCIOECONOMIC_EVIDENCE, SOCIOECONOMIC_INDICATORS, PUBLIC_OPINION_AI, METHODS, OUTCOMES } from './definition.js';
export { SOCIO_COLLECT, collectSocio, socioCandidatesFromItems, readJsonStat, toplineTable } from './collect.js';
export { SOCIO_CODE_SOURCES, SOCIO_SOURCE_LINKS, SOCIO_DATASETS, linkSocioSources, socioSourcesToCollect } from './sources.js';
export { STUDIES, SURVEYS, EUROSTAT_SERIES, CURATED_AS_OF as SOCIO_CURATED_AS_OF } from './curated.js';
export { codePublication } from './rules.js';

/** Link the sources of the three record types (idempotent). Nothing is collected here: collection runs inside the monthly cycle. */
export async function prepareSocio(db: Db) { return { sources: await linkSocioSources(db) }; }
