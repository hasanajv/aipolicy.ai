// AI Accountability & Remedy Observatory (brief §4.9; M3.21–M3.24; docs/ACCOUNTABILITY-REMEDY.md).
import type { Db } from '../../../db.js';
import type { Fetcher } from '../../../core/http.js';
import { linkAccountabilitySources } from './sources.js';
import { seedFromInstitutionPages, seedFromLawRecords } from './seed.js';
import { seedFromLegalTexts } from './legal-text.js';
import { proposeAllLinks } from './links.js';

export { ACCOUNTABILITY, TYPE, PRACTICAL, LEGAL_BASIS, CONTENTS, ADVICE, EFFECT_WORDS, standingNote, EXPORT_QUOTE } from './definition.js';
export { ACCOUNTABILITY_SOURCES, INSTITUTION_PAGES, LEGAL_PROVISIONS, cellarUrl, linkAccountabilitySources } from './sources.js';
export { seedFromInstitutionPages, seedFromLawRecords, kindsNamed, LAW_RULES } from './seed.js';
export { seedFromLegalTexts, parseArticles, provisionText, CELLAR_SOURCE } from './legal-text.js';
export { proposeAllLinks, proposeLawLinks, proposeEnforcementLinks, proposeIncidentLinks, instrumentOfUrl, instrumentsNamed, bareName, namesIn } from './links.js';

/**
 * Link the sources, create the first candidates (official institution pages, the Law & Standards Database, official legal
 * texts) and propose related records (idempotent). Nothing is published; AI is not used. `legalTexts: false` skips the
 * one request per act (the legal texts are read only when an administrator runs this).
 */
export async function prepareAccountability(db: Db, o: { fetcher?: Fetcher; legalTexts?: boolean; now?: Date } = {}) {
  const sources = await linkAccountabilitySources(db);
  const institution_pages = await seedFromInstitutionPages(db);
  const law_and_standards = await seedFromLawRecords(db);
  const legal_texts = o.legalTexts === false ? { skipped: 'not requested' } : await seedFromLegalTexts(db, { fetcher: o.fetcher, now: o.now });
  const links = await proposeAllLinks(db);
  return { sources, institution_pages, law_and_standards, legal_texts, links };
}
