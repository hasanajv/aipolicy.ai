// The title of a record of any record table, in SQL (cross-database duplicate list and the review list mirror).
// No imports on purpose: review/sync.ts and dedup/cross.ts both use it without an import cycle.
export const CROSS_TITLE_SQL = (t: string, i: string) => `coalesce(CASE ${t} WHEN 'intel_records' THEN (SELECT x.title FROM intel_records x WHERE x.id::text = ${i}) WHEN 'intel_institutions' THEN (SELECT x.name FROM intel_institutions x WHERE x.id::text = ${i})
  WHEN 'im_cases' THEN (SELECT x.title FROM im_cases x WHERE x.id = ${i}) WHEN 'algo_systems' THEN (SELECT coalesce(x.name_en, x.name_original) FROM algo_systems x WHERE x.id = ${i})
  WHEN 'obs_records' THEN (SELECT x.title FROM obs_records x WHERE x.id = ${i}) END, ${i})`;
