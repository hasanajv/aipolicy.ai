// The office lookup's part of the monthly update (Monday prompt of 7 Dec 2026, Phase 9 A.6; docs/OFFICE-LOOKUP.md §8).
// Not a new system: one step of the existing run (jobs/monthly-update.ts 'office-lookup', after the register refresh).
//   1. rebuild the institution index from the refreshed register (new, changed and withdrawn systems are flagged on the
//      office pages from first_seen / withdrawn_at; withdrawn systems stay visible, marked, never deleted);
//   2. propose new name variants and merges (checked as in point 1 of the spec; never merged by the rules);
//   3. re-check every official link a person recorded for an office;
//   4. take a letter template offline at once when the law behind it changed ("being re-checked");
//   5. write ts_points (indexed offices and published systems per country and level, kind b);
//   6. re-apply the go-live threshold (state only; the site's file is written by `npm run office-lookup:live`).
// The Monthly update page shows the step's counts: offices added, merges proposed, broken links, templates to re-check.
import type { Db } from '../../db.js';
import { buildIndex, writeSeries } from './build.js';
import { linkCheck, monthlyRecheck, type Fetcher } from './templates.js';
import { applyLive } from './live.js';

export async function monthlyOfficeLookup(db: Db, o: { runId?: number | null; fetcher?: Fetcher | null; now?: Date } = {}) {
  const built = await buildIndex(db, { by: o.runId ? `monthly update #${o.runId}` : 'monthly update' });
  const links = await linkCheck(db, o.fetcher ?? null);
  const templates = await monthlyRecheck(db, o.fetcher ?? null);
  const points = await writeSeries(db, { runId: o.runId ?? null, now: o.now });
  const live = await applyLive(db, { file: null });
  const summary = `Office lookup: ${built.bodies} offices in ${built.countries} countries (${built.added} added, ${built.gone} without a live system, kept); `
    + `${built.proposals} name variants proposed, ${built.auto_unchecked} automatic merges waiting for the check; ${links.broken} broken official links of ${links.checked}; `
    + `${templates.flagged.length} letter templates taken offline to be re-checked; ${points} monthly points; threshold ${live.met ? 'met' : `not met (${live.countries.length} of ${live.threshold.countries} countries)`}.`;
  return { summary, counts: { offices: built.bodies, added: built.added, gone: built.gone, proposals: built.proposals, merges_unchecked: built.auto_unchecked, broken_links: links.broken, templates_rechecking: templates.flagged.length, points, live_countries: live.countries.length },
    raw: { built, links, templates, live: { met: live.met, countries: live.countries.map((c) => c.code), merges: live.merges } } };
}
