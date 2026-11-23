// Standards Implementation Tracker (brief §4.11; docs/STANDARDS-IMPLEMENTATION.md): definition, catalogue of standard
// versions (free public metadata only), sources, first candidates from Official Journal acts and algorithm register
// entries, collection from the Commission's AI Act standardisation page, relationships. Everything here creates candidates
// or proposed links only; a person publishes and confirms. No AI.
import type { Db } from '../../../db.js';
import { linkStandardsSources } from './sources.js';
import { upsertCatalogue } from './catalogue.js';
import { seedFromOfficialActs, seedFromAlgorithmRegister } from './seed.js';
import { proposeAllLinks } from './links.js';

export { STANDARDS_IMPLEMENTATION, COMPLIES, ADOPTION_WORDS, standingNote } from './definition.js';
export { CATALOGUE, STANDARD_FAMILIES, matchStandards, upsertCatalogue, ojActKey } from './catalogue.js';
export { STANDARDS_COLLECT, collectForStandards, scheduleStandardsCollection, alreadyCited } from './collect.js';
export { linkStandardsSources, STANDARDS_SOURCES } from './sources.js';
export { seedFromOfficialActs, seedFromAlgorithmRegister, candidatesOfAct, candidatesOfEntry, actDate } from './seed.js';
export { proposeStandardLinks, proposeLawLinks, proposeRegisterLinks, proposeAllLinks, instrumentsNamed } from './links.js';

/** Link the sources, write the catalogue, create the first candidates from our own data and propose related records (idempotent). */
export async function prepareStandards(db: Db) {
  const sources = await linkStandardsSources(db);
  const catalogue = await upsertCatalogue(db);
  const officialJournal = await seedFromOfficialActs(db);
  const algorithmRegister = await seedFromAlgorithmRegister(db);
  const links = await proposeAllLinks(db);
  return { sources, catalogue, official_journal: officialJournal, algorithm_register: algorithmRegister, links };
}
