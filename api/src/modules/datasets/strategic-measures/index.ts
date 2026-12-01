// Strategic Measures (AI Geopolitics & Strategic Intelligence observatory; docs/OBSERVATORIES.md §26): definition, the
// curated list, collection (Federal Register API + official pages). Candidates only; a person publishes.
import type { Db } from '../../../db.js';
import { linkMeasureSources } from './collect.js';

export { STRATEGIC_MEASURES, TRACK_VOCAB, MEASURE_TYPES, MEASURE_STATUS, THRESHOLD_UNITS } from './definition.js';
export { CURATED_MEASURES, FR_STATUS } from './curated.js';
export { MEASURES_COLLECT, FR_SOURCE, PAGES_SOURCE, FR_RELEVANT, FR_EXCLUDED, FR_PROCEDURAL, firstSentences, collectMeasures, measureCandidates, measureSourcesToCollect, linkMeasureSources } from './collect.js';

import { linkGovernanceFeedSources } from './governance-feed.js';
export async function prepareMeasures(db: Db) { return { sources: await linkMeasureSources(db), law_and_standards_feed: await linkGovernanceFeedSources(db) }; }
export { GOVERNANCE_FEED_COLLECT, GOVERNANCE_FEED_SOURCES, collectGovernanceFeed, governanceCandidates, governanceFeedSourcesToCollect, linkGovernanceFeedSources } from './governance-feed.js';
