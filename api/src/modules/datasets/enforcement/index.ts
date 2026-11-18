// AI Regulatory Enforcement & Litigation Tracker (brief §4.8; docs/ENFORCEMENT.md): definition, sources, first
// candidates from our own data, collection. Everything here creates candidates only; a person publishes.
import type { Db } from '../../../db.js';
import { linkTrackerSources } from './sources.js';
import { seedFromIncidentMap, seedFromLawDatabase } from './seed.js';

export { ENFORCEMENT } from './definition.js';
export { ENFORCEMENT_COLLECT, collectForTracker, scheduleTrackerCollection } from './collect.js';
export { linkTrackerSources, TRACKER_SOURCES } from './sources.js';
export { seedFromIncidentMap, seedFromLawDatabase } from './seed.js';

/** Link the sources, then create the first candidates from the Incident Map and Law & Standards (idempotent). */
export async function prepareTracker(db: Db) {
  const sources = await linkTrackerSources(db);
  const incidentMap = await seedFromIncidentMap(db);
  const lawAndStandards = await seedFromLawDatabase(db);
  return { sources, incident_map: incidentMap, law_and_standards: lawAndStandards };
}
