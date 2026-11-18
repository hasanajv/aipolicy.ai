// AI Impact Assessment Registry (brief §4.5; docs/IMPACT-ASSESSMENTS.md): definition, sources, first candidates from the
// Algorithm Register, collection from Canada's Open Government Portal, relationships. Everything here creates candidates
// or proposed links only; a person publishes and confirms. No AI.
import type { Db } from '../../../db.js';
import { linkAssessmentSources } from './sources.js';
import { seedFromAlgorithmRegister } from './seed.js';
import { proposeRegisterLinks } from './links.js';

export { IMPACT_ASSESSMENTS, CERTIFYING, PLANNED_WORDS } from './definition.js';
export { ASSESSMENT_COLLECT, collectForAssessments, scheduleAssessmentCollection, fieldsOfPublished, alreadyCited } from './collect.js';
export { linkAssessmentSources, ASSESSMENT_SOURCES } from './sources.js';
export { seedFromAlgorithmRegister, candidatesOf, typeByRule, TYPE_RULES } from './seed.js';
export { proposeRegisterLinks } from './links.js';
export { publishedAssessment, ckanAiaConnector, IMPACT_ASSESSMENT_CONNECTORS } from './connectors.js';

/** Link the sources, create the first candidates from the Algorithm Register and propose links to its entries (idempotent). */
export async function prepareAssessments(db: Db) {
  const sources = await linkAssessmentSources(db);
  const algorithmRegister = await seedFromAlgorithmRegister(db);
  const links = await proposeRegisterLinks(db);
  return { sources, algorithm_register: algorithmRegister, links: { register: links } };
}
