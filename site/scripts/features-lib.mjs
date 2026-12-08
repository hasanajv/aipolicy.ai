// Node side of src/lib/features.js: the same content/features.json, for the post-build scripts.
import fs from 'node:fs';

const file = new URL('../src/content/features.json', import.meta.url);
import { resolveProfile } from '../src/lib/feature-profile.mjs';

const CONFIG = JSON.parse(fs.readFileSync(file, 'utf8'));
export const FEATURES = CONFIG.features;
// The same profile as the Astro build: the process environment first, then the files Astro reads for a production build.
const fromFiles = {};
for (const name of ['.env.production.local', '.env.local', '.env.production', '.env']) {
  let text = ''; try { text = fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8'); } catch { continue; }
  for (const m of text.matchAll(/^\s*(PUBLIC_FEATURE_PROFILE|PUBLIC_FEATURES_ON|PUBLIC_FEATURES_OFF)\s*=\s*["']?([^"'#\r\n]*)["']?/gm)) fromFiles[m[1]] ??= m[2].trim();
}
const setting = (k) => process.env[k] ?? fromFiles[k];
const { profile, switches } = resolveProfile(CONFIG, { PUBLIC_FEATURE_PROFILE: setting('PUBLIC_FEATURE_PROFILE'), PUBLIC_FEATURES_ON: setting('PUBLIC_FEATURES_ON'), PUBLIC_FEATURES_OFF: setting('PUBLIC_FEATURES_OFF') });
/** The build's feature profile: 'launch' or 'prelaunch'. */
export const PROFILE = profile;
const ALL = process.env.PUBLIC_FEATURES_ALL === '1';
// Data-driven features ("onWhenData": { file, list }): on exactly while that list of that content file has an entry.
const byData = (f) => { if (!f?.onWhenData) return null; try { return (JSON.parse(fs.readFileSync(new URL(`../src/content/${f.onWhenData.file}`, import.meta.url), 'utf8'))[f.onWhenData.list]?.length ?? 0) > 0; } catch { return false; } };
// A feature named in PUBLIC_FEATURES_ON for this build is on even before its data threshold (a review preview), as in src/lib/features.js.
const FORCED_ON = String(setting('PUBLIC_FEATURES_ON') ?? '').split(',').map((x) => x.trim()).filter(Boolean);
export const on = (key) => ALL || (FORCED_ON.includes(key) ? switches[key] === true : byData(FEATURES[key]) ?? switches[key] === true);

/** [{ key, route, prefix, fallback }] for every feature that is off. */
export function hiddenRoutes() {
  const out = [];
  for (const [key, f] of Object.entries(FEATURES)) {
    if (on(key)) continue;
    for (const r of f.routes ?? []) out.push({ key, route: r, prefix: false, fallback: f.fallback ?? '/' });
    for (const r of f.routePrefixes ?? []) out.push({ key, route: r, prefix: true, fallback: f.fallback ?? '/' });
  }
  return out;
}
/** The hidden route an address leads to, or null. */
export function hiddenMatch(href) {
  const s = String(href ?? '');
  let p;
  try { p = new URL(s, 'https://aipolicy.ai/').pathname; } catch { return null; }
  if (/^[a-z]+:/i.test(s) && !s.startsWith('https://aipolicy.ai/')) return null;
  if (!p.endsWith('/') && !/\.[a-z0-9]+$/i.test(p)) p += '/';
  return hiddenRoutes().find((h) => (h.prefix ? p.startsWith(h.route) : p === h.route)) ?? null;
}
