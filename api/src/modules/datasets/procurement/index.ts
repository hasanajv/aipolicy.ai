// AI Procurement & Vendor Database (brief §4.6; docs/PROCUREMENT.md): definition, sources, connectors, collection,
// relationships. Everything here creates candidates or proposed links only; a person publishes and confirms.
import type { Db } from '../../../db.js';
import { linkProcurementSources } from './sources.js';
import { proposeAssessmentLinks, proposeSystemLinks } from './links.js';

export { PROCUREMENT } from './definition.js';
export { PROCUREMENT_COLLECT, collectForProcurement, scheduleProcurementCollection, fieldsOf, entityByName } from './collect.js';
export { linkProcurementSources, PROCUREMENT_SOURCES } from './sources.js';
export { proposeSystemLinks, proposeAssessmentLinks } from './links.js';
export { selectNotice, technologyByRule, STRONG_TERMS, WEAK_TERMS, CODE_PREFIXES } from './selection.js';
export { tedNotice, ocdsNotice, usaNotice, tedQuery, PROCUREMENT_CONNECTORS } from './connectors.js';

/** Link the sources and propose relationships to Algorithm Register entries and impact assessments (idempotent). */
export async function prepareProcurement(db: Db) {
  const sources = await linkProcurementSources(db);
  const systems = await proposeSystemLinks(db);
  const assessments = await proposeAssessmentLinks(db);
  return { sources, links: { systems, assessments }, created: 0 };
}
