// Feature availability (owner decision 1 Dec 2026, "Everything visible is Live"; CLAUDE.md content rule 1).
// One switch per built-but-not-yet-operating feature, in content/features.json. Use these helpers instead of
// hard-coding a hide: on('ask') decides the header button, the Ask pages, the Hub's Ask link and every mention.
// Which switches are on is decided by the build's feature profile (PUBLIC_FEATURE_PROFILE=launch|prelaunch, default
// features.json `defaultProfile`; single overrides PUBLIC_FEATURES_ON / PUBLIC_FEATURES_OFF; lib/feature-profile.mjs).
//   on(key)            true when the feature operates in this build's profile (or PUBLIC_FEATURES_ALL=1 on a review
//                      preview, never production)
//   shown(item)        for content lists: an item with "liveWhen": "<key>" is kept only when on(key); one with
//                      "hideWhen": "<key>" only while that feature is off (the text that stands in for it)
//   hiddenHref(href)   true when the address leads to a page of a feature that is off (links to it are left out)
// Node scripts read the same file (scripts/drop-hidden-pages.mjs, scripts/check-public-build.mjs).
import F from '../content/features.json';
import COVERAGE from '../content/press-coverage.json';
import HISTORY_LIVE from '../content/law-provisions-history-live.json';
import SD_LIVE from '../content/state-duties-live.json';
import WTT_LIVE from '../content/where-to-turn-live.json';
import CTR_LIVE from '../content/commitments-tracker-live.json';
import PPR_LIVE from '../content/public-procurement-live.json';
import AAI_LIVE from '../content/accountability-index-live.json';
import OFL_LIVE from '../content/office-lookup-live.json';
import P10_SWITCH from '../content/debates-switch.json';   // Phase 10: a small index of debates-live.json (only the slugs), so the switch does not pull the records into the page scripts
import RP_LIVE from '../content/risk-profiles-live.json';   // Phase 8 A2: risk profiles that passed their link check
import { resolveProfile } from './feature-profile.mjs';

// Data-driven features ("onWhenData": { file, list }): on exactly while that list of that content file has an entry.
const DATA = { 'press-coverage.json': COVERAGE, 'state-duties-live.json': SD_LIVE, 'law-provisions-history-live.json': HISTORY_LIVE, 'where-to-turn-live.json': WTT_LIVE, 'commitments-tracker-live.json': CTR_LIVE, 'public-procurement-live.json': PPR_LIVE, 'accountability-index-live.json': AAI_LIVE, 'office-lookup-live.json': OFL_LIVE, 'debates-switch.json': P10_SWITCH, 'risk-profiles-live.json': RP_LIVE };
const byData = (f) => (f?.onWhenData ? (DATA[f.onWhenData.file]?.[f.onWhenData.list]?.length ?? 0) > 0 : null);

const env = (typeof import.meta !== 'undefined' && import.meta.env) || {};
const ALL = env.PUBLIC_FEATURES_ALL === '1';
// Named one by one: a client bundle only carries the PUBLIC_ values it reads by name.
const { profile, switches } = resolveProfile(F, { PUBLIC_FEATURE_PROFILE: env.PUBLIC_FEATURE_PROFILE, PUBLIC_FEATURES_ON: env.PUBLIC_FEATURES_ON, PUBLIC_FEATURES_OFF: env.PUBLIC_FEATURES_OFF });
/** The build's feature profile: 'launch' or 'prelaunch'. */
export const PROFILE = profile;

export const FEATURES = F.features;
const FORCED_ON = String(env.PUBLIC_FEATURES_ON ?? '').split(',').map((x) => x.trim()).filter(Boolean);

/** Whether a feature operates and may be shown. Unknown keys are off. */
export function on(key) {
  if (ALL) return true;
  // A feature named in PUBLIC_FEATURES_ON for this build is on even before its data threshold (a review preview).
  if (FORCED_ON.includes(key)) return switches[key] === true;
  const f = FEATURES[key], d = byData(f);
  return d ?? switches[key] === true;
}

/** Keeps a content item unless it names a feature that is off ("liveWhen": "ask"), or one that is on ("hideWhen"). */
export function shown(item) {
  if (!item || typeof item !== 'object') return true;
  if (item.liveWhen && !on(item.liveWhen)) return false;
  if (item.hideWhen && on(item.hideWhen)) return false;
  return true;
}

/**
 * A text with two wordings, by the state of one feature: { "when": "<key>", "on": "…", "off": "…" } gives the wording
 * for this build (e.g. what is said about AI while it is switched off, and once it is on). Any other value is returned
 * as it is, so a plain string needs no change where it is read.
 */
export function pick(v) {
  return v && typeof v === 'object' && !Array.isArray(v) && typeof v.when === 'string' ? (on(v.when) ? v.on : v.off) : v;
}

/**
 * Whether plans are on sale (subscriptions operate): the launch profile, or any other build once
 * content/arms/five-arms.json pricing.listed is true (pass that value). Says nothing about the Pricing page.
 */
export function plansOnSale(listed) {
  return on('subscriptions') && (listed === true || PROFILE === 'launch');
}

/**
 * Whether plans are on sale AND /pricing/ is listed (menu, app, sitemap, "Subscribe to ask"). The page has its own
 * switch, pricingPage, off in every profile since the owner hid it (2 Dec 2026); links to it then fall back.
 */
export function pricingListed(listed) {
  return plansOnSale(listed) && on('pricingPage');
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
