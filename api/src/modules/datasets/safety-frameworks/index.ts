// Safety Frameworks (AI Safety & Alignment observatory; docs/OBSERVATORIES.md §25): definition, the curated list, collection.
// Candidates only; a person publishes.
import type { Db } from '../../../db.js';
import { linkFrameworkSources } from './collect.js';

export { SAFETY_FRAMEWORKS, RISK_DOMAIN_VOCAB } from './definition.js';
export { FRAMEWORKS, RISK_DOMAINS, DOMAIN_RULES, domainsOf } from './frameworks.js';
export { FRAMEWORKS_COLLECT, FRAMEWORK_SOURCE, collectFrameworks, frameworkCandidates, frameworkSourcesToCollect, linkFrameworkSources } from './collect.js';

export async function prepareFrameworks(db: Db) { return { sources: await linkFrameworkSources(db) }; }
