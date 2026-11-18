// AI System Evaluation & Audit Observatory (brief §4.7; docs/EVALUATIONS.md): definition, sources, first candidates from
// the Algorithm Register, collection from AI security institutes' publication lists, relationships. Everything here
// creates candidates or proposed links only; a person publishes and confirms. No AI.
import type { Db } from '../../../db.js';
import { linkEvaluationSources } from './sources.js';
import { seedFromAlgorithmRegister } from './seed.js';
import { proposeAllLinks } from './links.js';

export { EVALUATIONS, CERTIFYING, OUTCOME_WORDS, COMPARING, isSelfReport, scopeNote } from './definition.js';
export { EVALUATION_COLLECT, collectForEvaluations, scheduleEvaluationCollection, alreadyCited, keywordMatcher, slugWords } from './collect.js';
export { linkEvaluationSources, EVALUATION_SOURCES } from './sources.js';
export { seedFromAlgorithmRegister, candidatesOf, typeByRule, categoryByRule, EVAL_LABEL } from './seed.js';
export { proposeRegisterLinks, proposeAllLinks } from './links.js';

/** Link the sources, create the first candidates from the Algorithm Register and propose related records (idempotent). */
export async function prepareEvaluations(db: Db) {
  const sources = await linkEvaluationSources(db);
  const algorithmRegister = await seedFromAlgorithmRegister(db);
  const links = await proposeAllLinks(db);
  return { sources, algorithm_register: algorithmRegister, links };
}
