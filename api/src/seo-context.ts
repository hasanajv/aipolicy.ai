// The dataset constants the indexing-eligibility rules need (modules/seo/eligibility.ts), gathered here because a
// shared module may not import dataset folders (scripts/check-boundaries.mjs R4). Used by routes/seo.ts and the worker.
import { REQUIRED_FIELDS, positionRequired } from './incidents/constants.js';
import { sourceAuditHolds } from './intel/snapshot-publish.js';
import { LAW_DEVELOPMENT_FIELDS, LAW_RECORD_FIELDS } from './intel/public-fields.js';
import { computeVisibility } from './modules/publishing/field-visibility.js';
import type { EligibilityContext } from './modules/seo/eligibility.js';

export function seoContext(): EligibilityContext {
  return {
    incidentRequired: REQUIRED_FIELDS,
    positionRequired: (g) => positionRequired(g),
    lawAuditHolds: [...sourceAuditHolds().values()].map((h) => ({ country: h.country ?? null, title: h.title, target_type: h.target_type })),
    // = routes/intel.ts sectorsShown(): a sector page exists only while records or developments show their sectors.
    hubSectorsShown: async (db) => (await computeVisibility(db, LAW_RECORD_FIELDS)).shows('sectors') || (await computeVisibility(db, LAW_DEVELOPMENT_FIELDS)).shows('sectors'),
  };
}
