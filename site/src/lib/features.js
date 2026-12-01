// Feature availability (owner decision 1 Dec 2026, "Everything visible is Live"; CLAUDE.md content rule 1).
// One switch per built-but-not-yet-operating feature, in content/features.json. Use these helpers instead of
// hard-coding a hide: on('ask') decides the header button, the Ask pages, the Hub's Ask link and every mention.
//   on(key)            true when the feature operates (or PUBLIC_FEATURES_ALL=1 on a review preview, never production)
//   shown(item)        for content lists: an item with "liveWhen": "<key>" is kept only when on(key); one with
//                      "hideWhen": "<key>" only while that feature is off (the text that stands in for it)
//   hiddenHref(href)   true when the address leads to a page of a feature that is off (links to it are left out)
// Node scripts read the same file (scripts/drop-hidden-pages.mjs, scripts/check-public-build.mjs).
import F from '../content/features.json';

const env = (typeof import.meta !== 'undefined' && import.meta.env) || {};
const ALL = env.PUBLIC_FEATURES_ALL === '1';

export const FEATURES = F.features;

/** Whether a feature operates and may be shown. Unknown keys are off. */
export function on(key) {
  if (ALL) return true;
  return FEATURES[key]?.on === true;
}

/** Keeps a content item unless it names a feature that is off ("liveWhen": "ask"), or one that is on ("hideWhen"). */
export function shown(item) {
  if (!item || typeof item !== 'object') return true;
  if (item.liveWhen && !on(item.liveWhen)) return false;
  if (item.hideWhen && on(item.hideWhen)) return false;
  return true;
}

/** Every route of every feature that is off: [{ key, route, prefix }]. */
export function hiddenRoutes() {
  const out = [];
  for (const [key, f] of Object.entries(FEATURES)) {
    if (on(key)) continue;
    for (const r of f.routes ?? []) out.push({ key, route: r, prefix: false });
    for (const r of f.routePrefixes ?? []) out.push({ key, route: r, prefix: true });
  }
  return out;
}

/** True when `href` (a site path, with or without query or fragment) leads to a hidden page. */
export function hiddenHref(href) {
  const s = String(href ?? '');
  if (!s.startsWith('/') || s.startsWith('//')) return false;
  let p = s.split(/[?#]/)[0];
  if (!p.endsWith('/')) p += '/';
  return hiddenRoutes().some((h) => (h.prefix ? p.startsWith(h.route) : p === h.route));
}
