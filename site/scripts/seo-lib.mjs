// Shared by the SEO build steps (docs/SEO-ARCHITECTURE.md, WP-1): seo-sitemaps.mjs, seo-redirects.mjs, seo-check.mjs.
// Reads the BUILT HTML (never the sources), so what is checked and listed is exactly what is deployed.
// No dependencies: Astro writes regular, double-quoted attributes, which these small readers rely on.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const SITE = 'https://aipolicy.ai';
export const siteDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** The build folder: the first command-line argument (relative to site/), else site/dist. */
export const distOf = (arg) => path.resolve(siteDir, arg || 'dist');

/** Sitemap groups (docs/SEO-ARCHITECTURE.md §2.5). A page may state its own with <meta name="aip:sitemap">. */
export const GROUPS = ['pages', 'countries', 'laws', 'incidents', 'observatories', 'register', 'research', 'news'];
/** Groups of data-driven pages: the thin-page guard (≥ 120 words of record content) applies to them. */
export const RECORD_GROUPS = new Set(['countries', 'laws', 'incidents', 'observatories', 'register', 'research']);
const OBSERVATORIES = 'enforcement|impact-assessments|evaluations|standards-implementation|accountability';
/** The group of a URL path when the page does not state one. */
export function groupOfPath(p) {
  if (/^\/news\//.test(p)) return 'news';
  if (/^\/intelligence-hub\/countries\/[^/]+\/$/.test(p)) return 'countries';
  if (/^\/intelligence-hub\/algorithm-register\/country\/[^/]+\/$/.test(p)) return 'register';
  if (/^\/intelligence-hub\/(record|institution|sector)\/[^/]+\/$/.test(p)) return 'laws';
  if (/^\/registry\/incident-map\/case\/[^/]+\/$/.test(p)) return 'incidents';
  if (new RegExp(`^/(${OBSERVATORIES})/record/[^/]+/$`).test(p) || /^\/governance-implementation\/(indicator|jurisdiction)\/[^/]+\/$/.test(p)) return 'observatories';
  if (/^\/research\/output\/[^/]+\/$/.test(p)) return 'research';
  return 'pages';
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const decode = (s) => String(s ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
  return ENTITIES[e.toLowerCase()] ?? m;
});
export const xmlEscape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const attr = (tag, name) => { const m = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag); return m ? decode(m[2] ?? m[3] ?? m[4] ?? '') : null; };
const tagsOf = (html, name) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'gi'))].map((m) => m[0]);
const metaNamed = (head, name) => { for (const t of tagsOf(head, 'meta')) if ((attr(t, 'name') ?? attr(t, 'property'))?.toLowerCase() === name) return attr(t, 'content'); return null; };
/** Visible text of an HTML fragment (scripts, styles and tags removed, whitespace collapsed). */
// The styled platform name (lib/brand.js BRAND_HTML) is read as the one word "aipolicy", not "ai policy".
export const textOf = (html) => decode(html.replace(/<(script|style|template|noscript)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<span class="brand"><span class="brand-ai">ai<\/span>policy<\/span>/g, 'aipolicy').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
export const wordsOf = (text) => text.split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** Every built HTML page: { file, path, ... } with path the URL path ('/a/b/' for a/b/index.html, '/404.html' for 404.html). */
export function readPages(dist) {
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!e.name.endsWith('.html')) continue;
      const rel = path.relative(dist, p).split(path.sep).join('/');
      const urlPath = rel === 'index.html' ? '/' : rel.endsWith('/index.html') ? `/${rel.slice(0, -'index.html'.length)}` : `/${rel}`;
      out.push(parsePage(fs.readFileSync(p, 'utf8'), urlPath, p));
    }
  };
  walk(dist);
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

/** The inner HTML of the first element carrying `attribute`, with nested elements of the same name balanced. */
export function elementWith(html, attribute) {
  const open = new RegExp(`<([a-z][a-z0-9-]*)\\b[^>]*\\s${attribute}(?=[\\s=>/])[^>]*>`, 'i').exec(html);
  if (!open) return null;
  const name = open[1].toLowerCase();
  const re = new RegExp(`<(/?)${name}\\b[^>]*>`, 'gi');
  re.lastIndex = open.index + open[0].length;
  let depth = 1, m;
  while ((m = re.exec(html))) {
    if (m[1]) { if (--depth === 0) return html.slice(open.index + open[0].length, m.index); }
    else if (!m[0].endsWith('/>')) depth++;
  }
  return html.slice(open.index + open[0].length);
}

export function parsePage(html, urlPath, file = null) {
  const headEnd = html.search(/<\/head>/i);
  const head = headEnd >= 0 ? html.slice(0, headEnd) : html;
  const body = headEnd >= 0 ? html.slice(headEnd) : html;
  const bodyNoScript = body.replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, ' ');
  const titleM = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(head);
  const robots = [metaNamed(head, 'robots'), metaNamed(head, 'googlebot')].filter(Boolean).join(',').toLowerCase();
  const canonicals = tagsOf(head, 'link').filter((t) => (attr(t, 'rel') ?? '').toLowerCase().split(/\s+/).includes('canonical')).map((t) => attr(t, 'href'));
  const descriptions = tagsOf(head, 'meta').filter((t) => attr(t, 'name')?.toLowerCase() === 'description').map((t) => attr(t, 'content') ?? '');
  const h1 = (bodyNoScript.match(/<h1\b/gi) ?? []).length;
  const images = tagsOf(bodyNoScript, 'img').map((t) => ({ src: attr(t, 'src'), alt: attr(t, 'alt'), width: attr(t, 'width'), height: attr(t, 'height') }));
  const hreflangs = tagsOf(head, 'link').filter((t) => attr(t, 'hreflang') != null).map((t) => ({ lang: attr(t, 'hreflang'), href: attr(t, 'href') }));
  const meta = {};
  for (const t of tagsOf(head, 'meta')) { const n = (attr(t, 'name') ?? attr(t, 'property'))?.toLowerCase(); if (n && !(n in meta)) meta[n] = attr(t, 'content'); }
  const htmlLang = attr(tagsOf(html, 'html')[0] ?? '', 'lang');
  const links = tagsOf(bodyNoScript, 'a').map((t) => attr(t, 'href')).filter((h) => h != null);
  const jsonld = [...html.matchAll(/<script\b[^>]*type\s*=\s*"application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  // Record content for the thin-page guard: the element marked data-seo-content if any, else <main>, else the body.
  const marked = elementWith(bodyNoScript, 'data-seo-content');
  const main = /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(bodyNoScript);
  const contentText = textOf(marked ?? (main ? main[1] : bodyNoScript));
  return {
    file, path: urlPath, title: titleM ? decode(titleM[1]).replace(/\s+/g, ' ').trim() : null,
    descriptions, description: descriptions[0] ?? null, robots, noindex: /\bnoindex\b|\bnone\b/.test(robots),
    canonicals, canonical: canonicals[0] ?? null, h1, images, links, jsonld, hreflangs, meta, htmlLang, bodyText: textOf(bodyNoScript), html,
    group: metaNamed(head, 'aip:sitemap'), lastmod: metaNamed(head, 'aip:lastmod') ?? metaNamed(head, 'article:modified_time'),
    ogImage: metaNamed(head, 'og:image'),
    words: wordsOf(contentText),
    // Fingerprint of what a reader sees (title, description, visible text of the content). Asset names and inline script
    // hashes change on every build and are left out, so the fingerprint changes only when the page's text changes.
    fingerprint: crypto.createHash('sha256').update(JSON.stringify([titleM?.[1] ?? '', descriptions[0] ?? '', contentText])).digest('hex').slice(0, 32),
  };
}

/** The date a JSON-LD block states for the page (dateModified, else datePublished), if any. */
export function jsonLdDate(page) {
  for (const raw of page.jsonld) {
    try {
      const items = [JSON.parse(raw)].flat().flatMap((x) => (x && x['@graph'] ? x['@graph'] : [x]));
      for (const it of items) { const d = it?.dateModified ?? it?.datePublished; if (d && !Number.isNaN(Date.parse(d))) return new Date(d).toISOString(); }
    } catch { /* invalid JSON-LD is reported by seo-check */ }
  }
  return null;
}

/** robots.txt rules of the `User-agent: *` group: [{ allow: boolean, path }]. */
export function robotsRules(text) {
  const groups = []; let cur = null, lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) continue;
    const [k, ...rest] = line.split(':'); const key = k.trim().toLowerCase(); const v = rest.join(':').trim();
    if (key === 'user-agent') { if (!lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur); } cur.agents.push(v.toLowerCase()); lastWasAgent = true; continue; }
    lastWasAgent = false;
    if (cur && (key === 'allow' || key === 'disallow') && v) cur.rules.push({ allow: key === 'allow', path: v });
  }
  return groups.find((g) => g.agents.includes('*'))?.rules ?? [];
}
/** Whether a path is blocked by those rules (longest match wins; Allow wins a tie, as Google reads it). */
export function robotsBlocked(rules, p) {
  let best = null;
  for (const r of rules) {
    const pat = r.path.endsWith('$') ? r.path.slice(0, -1) : r.path;
    const ok = r.path.endsWith('$') ? p === pat : p.startsWith(pat.replace(/\*.*$/, ''));
    if (ok && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
  }
  return !!best && !best.allow;
}

/** Netlify `_redirects` lines: { from, query, to, status, force }. */
export function readRedirects(file) {
  if (!fs.existsSync(file)) return [];
  // A comment starts a line or a word (as Netlify reads the file): the '#' in a target such as /about/#alignment is not one.
  return fs.readFileSync(file, 'utf8').split(/\r?\n/).map((l) => l.replace(/(^|\s)#.*/, '').trim()).filter(Boolean).map((l) => {
    const parts = l.split(/\s+/);
    const from = parts[0];
    const query = parts.slice(1).filter((x) => /^[a-z_]+=/i.test(x) && !/^\//.test(x) && !/^https?:/.test(x));
    const rest = parts.slice(1 + query.length);
    const statusRaw = rest[1] ?? '301';
    return { from, query, to: rest[0], status: Number(statusRaw.replace('!', '')), force: statusRaw.endsWith('!') };
  });
}

/** The page a site URL path resolves to in the build, or null. Handles '/a/b/', '/a/b' (Netlify adds the slash) and files. */
export function resolveInBuild(dist, urlPath) {
  let p;
  try { p = decodeURIComponent(urlPath); } catch { p = urlPath; }
  const abs = path.join(dist, p);
  if (!abs.startsWith(dist)) return null;
  if (p.endsWith('/')) return fs.existsSync(path.join(abs, 'index.html')) ? path.join(abs, 'index.html') : null;
  if (fs.existsSync(abs) && fs.statSync(abs).isFile()) return abs;
  if (fs.existsSync(path.join(abs, 'index.html'))) return path.join(abs, 'index.html');
  if (fs.existsSync(`${abs}.html`)) return `${abs}.html`;
  return null;
}
