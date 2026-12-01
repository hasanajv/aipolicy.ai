// The AI Risk Intelligence Observatory's record types and collection (docs/OBSERVATORIES.md §29). Candidates only; a person publishes.
import type { Db } from '../../../db.js';
import { linkRiskSources } from './sources.js';

export { AI_RISK_REGISTER, AI_SECURITY_INCIDENTS, AI_RISK_ASSESSMENTS, RISK_REGISTER_CATEGORIES, EVIDENCE_LEVELS, RISK_CODES } from './definition.js';
export { RISK_COLLECT, collectRisk, riskCandidatesFromItems, MISUSE_RULE, codeFromTitle } from './collect.js';
export { RISK_CODE_SOURCES, RISK_SOURCE_LINKS, RISK_DATASETS, linkRiskSources, riskSourcesToCollect } from './sources.js';
export { ASSESSMENTS, STATEMENTS, ADVISORIES, CURATED_AS_OF } from './curated.js';
export { readAtlas } from './atlas.js';

/** Link the sources of the three record types (idempotent). Nothing is collected here: collection runs inside the monthly cycle. */
export async function prepareRisk(db: Db) { return { sources: await linkRiskSources(db) }; }
