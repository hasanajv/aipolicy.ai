// AI Governance Implementation Observatory (brief §4.10; migration 145; docs/GOVERNANCE-IMPLEMENTATION.md).
// A researcher-controlled indicator framework, not a record observatory and not a ranking.
import type { Db } from '../../../db.js';
import { seedCodebook } from './store.js';
import { deriveProposals } from './derive.js';
import { linkRulesInPracticeSources } from './sources.js';

export * from './codebook.js';
export * from './store.js';
export * from './derive.js';
export * from './public.js';
export * from './export.js';
export { RULES_IN_PRACTICE_SOURCES, linkRulesInPracticeSources } from './sources.js';

export const DATASET_ID = 'governance-implementation';

/** Writes the draft codebook (never overwriting an edited indicator) and proposes values from the platform's published data. */
export async function prepareGovernance(db: Db, by = 'governance prepare', now = new Date()) {
  const codebook = await seedCodebook(db, by);
  const derivation = await deriveProposals(db, by, now);
  const sources = await linkRulesInPracticeSources(db);
  return { codebook, derivation, sources };
}
