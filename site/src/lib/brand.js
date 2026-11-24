// The platform name (owner brand rule, 24 Nov 2026, docs/architecture/DECISIONS.md): always "aipolicy", lower case,
// one word. Rendered as page text it shows "ai" in the brand red and "policy" in ink (classes .brand / .brand-ai in
// styles/global.css, which also adapt the colours on dark backgrounds and inside buttons). Plain text everywhere else
// (<title>, meta, alt text, e-mails, files).
//
// Used at build time only: by the Brand components (Brand.astro, Brand.jsx), by Preact islands through brandify(),
// and by src/middleware.js for text that the .astro pages render from content json. No script walks the DOM in the
// browser.

// The word on its own: not part of an address, e-mail, file name or identifier
// (info@aipolicy.ai, aipolicy.ai/…, aipolicy-report.txt, aipolicy_cookie stay as they are).
export const BRAND_RX = /(?<![\w@./:#-])aipolicy(?![\w@-]|\.\w)/g;

export const BRAND_HTML = '<span class="brand"><span class="brand-ai">ai</span>policy</span>';

/** Split a plain string into text pieces and `true` markers where the brand name stands. */
export function brandSplit(text) {
  if (typeof text !== 'string' || !text.includes('aipolicy')) return [text];
  const out = [];
  let last = 0;
  for (const m of text.matchAll(BRAND_RX)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(true);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out.length ? out : [text];
}

// Elements whose text is never styled: raw text, form option labels, code samples, drawings, and hydrated Preact
// islands (they style their own text with brandify(), so the server HTML and the browser render match).
const SKIP = new Set(['head', 'title', 'script', 'style', 'textarea', 'option', 'select', 'pre', 'code', 'kbd', 'samp', 'svg', 'math', 'astro-island', 'template']);
const RAW = new Set(['script', 'style', 'textarea', 'title']);
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const TOKEN = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<![^>]*>|<\/?([a-zA-Z][\w:-]*)(?:[^>"']|"[^"]*"|'[^']*')*>/g;

/**
 * Style the brand name in the text of an HTML string (never inside tags, attributes or the elements above).
 * An element can opt out with the attribute data-brand="plain".
 */
export function brandHtml(html) {
  if (typeof html !== 'string' || !html.includes('aipolicy')) return html;
  let out = '';
  let pos = 0;
  let skip = null; // { name, depth }
  TOKEN.lastIndex = 0;
  const text = (s) => (skip || !s.includes('aipolicy') ? s : s.replace(BRAND_RX, BRAND_HTML));
  let m;
  while ((m = TOKEN.exec(html))) {
    out += text(html.slice(pos, m.index)) + m[0];
    pos = TOKEN.lastIndex;
    const tag = m[0];
    const name = m[1]?.toLowerCase();
    if (!name) continue;
    const closing = tag.startsWith('</');
    const selfClosing = tag.endsWith('/>') || VOID.has(name);
    if (!closing && RAW.has(name)) {
      // Raw text: jump to the closing tag without reading the content as markup.
      const end = html.toLowerCase().indexOf(`</${name}`, pos);
      const stop = end < 0 ? html.length : end;
      out += html.slice(pos, stop);
      pos = stop;
      TOKEN.lastIndex = stop;
      continue;
    }
    if (skip) {
      if (name === skip.name && !selfClosing) skip.depth += closing ? -1 : 1;
      if (skip.depth === 0) skip = null;
      continue;
    }
    if (!closing && !selfClosing && (SKIP.has(name) || /\sdata-brand=["']?plain/.test(tag))) skip = { name, depth: 1 };
  }
  return out + text(html.slice(pos));
}

/** Browser only: put `text` into `el` (as textContent would), with the brand name styled. For the few islands that
 *  update a static element of the page after loading data. */
export function setBrandText(el, text) {
  el.replaceChildren(...brandSplit(String(text ?? '')).map((p) => {
    if (p !== true) return p;
    const b = document.createElement('span'); b.className = 'brand';
    const a = document.createElement('span'); a.className = 'brand-ai'; a.textContent = 'ai';
    b.append(a, 'policy');
    return b;
  }));
}
