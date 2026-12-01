// Public-build check (owner decisions of 1 Dec 2026: "Everything visible is Live"; IA review §4.4 item 4).
//   node scripts/check-public-build.mjs [distDir] [--review-preview] [--all]   (--all: list every problem, not the first 200)
// Fails when a built page
//   1. shows a review or status marker in its visible text: "Review preview", "DRAFT", "Draft page", "(draft)",
//      "In build", "Planned" as a status, "in development", "coming soon" (record vocabularies such as an algorithm's
//      own status "In development" / "Planned" or an assessment that is "planned" are allowed by ALLOW below);
//   2. links (href or form action) to a page of a feature that is switched off (content/features.json).
// Review-preview builds are exempt (PUBLIC_OBS_REVIEW_PREVIEW=1, PUBLIC_NEWS_DIGEST_REVIEW_PREVIEW=1,
// PUBLIC_FEATURES_ALL=1 or --review-preview): they are never published. Script bundles are scanned for links to hidden
// pages as a warning only (a bundle also holds code paths that never render while the feature is off); the rendered
// pages are checked in the browser by the smoke test.
import fs from 'node:fs';
import path from 'node:path';
import { hiddenMatch } from './features-lib.mjs';

const args = process.argv.slice(2);
const dist = path.resolve(new URL('..', import.meta.url).pathname, args.find((a) => !a.startsWith('--')) || 'dist');
const preview = args.includes('--review-preview') || ['PUBLIC_OBS_REVIEW_PREVIEW', 'PUBLIC_NEWS_DIGEST_REVIEW_PREVIEW', 'PUBLIC_FEATURES_ALL'].some((k) => process.env[k] === '1');
if (!fs.existsSync(dist)) { console.error(`${dist} not found — run astro build first`); process.exit(1); }
if (preview) { console.log(`✓ ${path.basename(dist)}/ is a review-preview build: public-build markers not checked`); process.exit(0); }

const BANNED = [
  [/review preview/i, 'Review preview'],
  [/\bDRAFT\b/, 'DRAFT'],
  [/\bdraft page\b/i, 'Draft page'],
  [/\(draft\)/i, '(draft)'],
  [/\bdraft awaiting\b/i, 'draft awaiting approval'],
  [/\bin build\b/i, 'In build'],
  [/\bplanned\b/i, 'Planned'],
  [/\bin development\b/i, 'in development'],
  [/\bcoming soon\b/i, 'coming soon'],
];
// Record vocabularies and plain uses that are not a feature status (matched against the text around the hit).
const ALLOW = [
  /in use,? in development,? pilot,? planned/i,           // Global Algorithm Register: a system's own declared status
  /In use In development Pilot Planned/,                   // the same as a filter
  /planned or required assessment/i, /Planned is not completed/i, /\bplanned (assessment|review|start|date|application)/i,   // Impact assessments
  /status:? (in development|planned)/i,
];
// Historical records keep their words: the changelog and the corrections history quote what the site said then.
const EXEMPT_PAGES = ['changelog/index.html', 'corrections/index.html'];

const visible = (html) => html
  .replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<[^>]*\b(?:title|aria-label|alt|placeholder)="([^"]*)"[^>]*>/gi, ' $1 ')
  .replace(/<meta\b[^>]*\bname="description"[^>]*\bcontent="([^"]*)"[^>]*>/gi, ' $1 ')
  .replace(/<title>([\s\S]*?)<\/title>/gi, ' $1 ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/\s+/g, ' ');

const problems = [];
const warnings = new Map();
const walk = (dir) => {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) { walk(p); continue; }
    const rel = path.relative(dist, p).split(path.sep).join('/');
    if (name.endsWith('.html')) {
      const html = fs.readFileSync(p, 'utf8');
      if (!EXEMPT_PAGES.includes(rel)) {
        const text = visible(html);
        for (const [re, label] of BANNED) {
          const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
          for (const m of text.matchAll(g)) {
            const around = text.slice(Math.max(0, m.index - 70), m.index + m[0].length + 50);
            if (ALLOW.some((a) => a.test(around))) continue;
            problems.push(`${rel}: "${label}" … ${around.trim()} …`);
          }
        }
      }
      for (const m of html.matchAll(/\b(?:href|action)="([^"]*)"/g)) {
        const h = hiddenMatch(m[1].replace(/&amp;/g, '&'));
        if (h) problems.push(`${rel}: links to ${m[1]} (feature "${h.key}" is off)`);
      }
    } else if (name.endsWith('.js')) {
      const js = fs.readFileSync(p, 'utf8');
      for (const m of js.matchAll(/["'`](\/[a-z0-9\-/]*\/)(?:\?[^"'`]*)?["'`]/g)) {
        const h = hiddenMatch(m[1]);
        if (h && !h.prefix) { const k = `${m[1]} (${h.key})`; warnings.set(k, (warnings.get(k) ?? new Set()).add(rel)); }
      }
    }
  }
};
walk(dist);
if (warnings.size) console.warn(`! script bundles that mention hidden pages (not rendered while off; checked in the browser):\n  ${[...warnings].map(([k, v]) => `${k}: ${[...v].slice(0, 3).join(', ')}${v.size > 3 ? ` +${v.size - 3}` : ''}`).join('\n  ')}`);
if (problems.length) {
  const shown = args.includes('--all') ? problems : problems.slice(0, 200);
  console.error(`✗ public build ${path.basename(dist)}/ shows review/status markers or links to hidden features (${problems.length}):\n  ${shown.join('\n  ')}${problems.length > shown.length ? `\n  … and ${problems.length - shown.length} more` : ''}`);
  process.exit(1);
}
console.log(`✓ ${path.basename(dist)}/: no review or status markers, no links to switched-off features`);
