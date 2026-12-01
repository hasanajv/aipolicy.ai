// Node side of src/lib/features.js: the same content/features.json, for the post-build scripts.
import fs from 'node:fs';

const file = new URL('../src/content/features.json', import.meta.url);
export const FEATURES = JSON.parse(fs.readFileSync(file, 'utf8')).features;
const ALL = process.env.PUBLIC_FEATURES_ALL === '1';
export const on = (key) => ALL || FEATURES[key]?.on === true;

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
