// The glossary (content/glossary.json, DRAFT; docs/WORDING-PACK-GLOSSARY.md): lookups for the tap-to-define words
// (Term.jsx), the "In plain words" box (PlainWords.jsx) and the glossary page (/glossary/).
import G from '../../content/glossary.json';
import P from '../../content/plain-words.json';
import { hiddenHref } from '../../lib/features.js';

export const GLOSSARY = G;
export const GLOSSARY_HREF = '/glossary/';
export const TERMS = new Map(G.terms.map((t) => [t.id, t]));
export const termHref = (id) => `${GLOSSARY_HREF}#${id}`;

/** The pages a term appears on, as links: only pages that have a name, exist publicly and are not hidden. */
export function appearsOn(term) {
  return (term.appearsOn ?? []).map((k) => ({ key: k, href: G.pages[k], name: P.pages[k]?.name, hold: P.pages[k]?.showOnlyWhen }))
    .filter((p) => p.href && p.name && !p.hold && !hiddenHref(p.href));
}

const rx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/**
 * Finds the first use of each glossary term in a text. Returns the text as pieces: strings, and { id, text } for a
 * marked word. `ids`: the terms that may be marked (a page's `terms` in plain-words.json); `used`: a Set shared across
 * calls on one page, so a term is marked once per page. A term or one of its aliases matches as a whole word, in any
 * letter case, with a plural "s" allowed.
 */
export function markTerms(text, ids, used = new Set()) {
  let parts = [String(text ?? '')];
  for (const id of ids ?? []) {
    const t = TERMS.get(id);
    if (!t || used.has(id)) continue;
    const names = [t.term, ...(t.aliases ?? [])].sort((a, b) => b.length - a.length).map(rx);
    const re = new RegExp(`(?<![\\w-])(${names.join('|')})(s|es)?(?![\\w-])`, 'i');
    for (let i = 0; i < parts.length; i++) {
      if (typeof parts[i] !== 'string') continue;
      const m = re.exec(parts[i]);
      if (!m) continue;
      parts.splice(i, 1, parts[i].slice(0, m.index), { id, text: m[0] }, parts[i].slice(m.index + m[0].length));
      used.add(id);
      break;
    }
  }
  return parts.filter((p) => p !== '');
}
