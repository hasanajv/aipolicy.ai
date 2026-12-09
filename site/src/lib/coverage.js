// The one count of "jurisdictions covered" (owner, 9 Dec 2026: the home screen said 130 and the Databases page 129
// because each counted in its own way). Both read GET /v1/coverage and use these two helpers, so the figure cannot drift.
/** Rows of /v1/coverage with at least one published entry in any dataset. */
export const coveredRows = (d) => (Array.isArray(d?.rows) ? d.rows : []).filter((r) => publishedIn(r).length > 0);
/** The datasets a coverage row has published entries in. */
export const publishedIn = (r) => Object.entries(r?.cells || {}).filter(([, c]) => (c?.published ?? 0) > 0).map(([k]) => k);
