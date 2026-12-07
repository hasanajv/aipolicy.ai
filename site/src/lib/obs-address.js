// Where a former observatory view lives since the Phase 1 regrouping (owner, 7 Dec 2026; docs/REDIRECTS-2026-12.md).
// The API slugs (frontier-ai, ai-safety, …) are unchanged; the public addresses are those of the four observatories
// (content/arms/observatories.json `items`): the first part of an observatory is its page, any other part has its own
// sub-address /observatories/<observatory>/<part>/. A view that is the first part of an observatory is addressed there
// before any other use of it. AI Research Intelligence is a tool of Research & Analysis.
import O from '../content/arms/observatories.json';

/** [{ obs, part, index, href }] for every part of every observatory. */
export const OBS_PARTS = O.items.flatMap((obs) => (obs.parts ?? []).map((part, index) => ({
  obs, part, index,
  href: part.href ?? (index === 0 ? `/observatories/${obs.slug}/` : `/observatories/${obs.slug}/${part.key}/`),
})));

/** The public address of a former observatory view, by its API slug; with a tracker key, the part that shows that tracker
 *  (a view split between parts, e.g. AI Geopolitics: its trackers are in "Chips and export controls"). */
export function obsHref(apiKey, tracker) {
  if (apiKey === O.researchTool.slug) return '/research/intelligence/';
  const all = OBS_PARTS.filter((p) => p.part.api === apiKey);
  const own = tracker ? all.filter((p) => !p.part.scope || (p.part.scope.trackers ?? []).includes(tracker)) : all;
  const ps = own.length ? own : all;
  const best = ps.find((p) => p.index === 0) ?? ps[0];
  return best?.href ?? '/observatories/';
}

/** Whether some part shows this tracker of a view (a part with a `scope` shows only the trackers it names). */
export const obsPartShows = (apiKey, tracker) => OBS_PARTS.some((p) => p.part.api === apiKey && (!p.part.scope || (p.part.scope.trackers ?? []).includes(tracker)));
/** The observatory name under which a split view's tracker is shown (null for a view shown whole: its own name applies). */
export function obsPartName(apiKey, tracker) {
  const p = OBS_PARTS.find((x) => x.part.api === apiKey && x.part.scope && (x.part.scope.trackers ?? []).includes(tracker));
  return p ? p.obs.name : null;
}
