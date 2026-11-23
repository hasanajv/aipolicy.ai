// The intelligence layer (Phase 5, deterministic parts; docs/INTELLIGENCE.md): country, organisation and sector profiles,
// comparisons, time series and cross-database related records, from published data only. No AI.
export * from './notes.js';
export * from './datasets.js';
export * from './sectors.js';
export * from './related.js';
export * from './countries.js';
export * from './sector-profiles.js';
export * from './trends.js';
export * from './organisations.js';

import { ADAPTERS } from './datasets.js';
import { SECTORS } from './sectors.js';
import { TYPE_LABELS, ROLE_LABELS, GROUPING_BASIS } from './organisations.js';
/** Every text the API gives the pages, collected for the owner's review; site/src/content/hub/intelligence.json `api` holds
 *  the same (test/intelligence.test.ts). */
export const API_WORDING = {
  rules: Object.fromEntries(ADAPTERS.map((a) => [a.id, a.rules])),
  sectors: Object.fromEntries(SECTORS.map((s) => [s.code, { label: s.label, note: s.note ?? null }])),
  types: TYPE_LABELS, roles: ROLE_LABELS, grouping: GROUPING_BASIS,
};
