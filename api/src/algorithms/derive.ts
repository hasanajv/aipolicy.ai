// The derived codes of the Global Algorithm Register: policy area, function, technology, role in decisions, status and
// developer type. A faithful port of the research module shared/derive.py; the keyword lists and label maps are in
// derive-data.ts (generated from that module, every language pooled). All rules are deterministic and conservative:
// when no rule fires the result is not_coded / not_stated, never a default guess.
//
// KEYWORD SYNTAX (matching is on lower-cased, NFKC-normalised text):
//   'word'    matches at a word START (prefix match: 'tax' matches 'taxes')
//   '=word'   matches the whole word only
//   '~word'   matches anywhere, also inside compounds
import { DERIVE_DATA as D } from './derive-data.js';

export type Coded = [code: string, basis: 'source_field' | 'rule' | 'not_coded'];
type Text = string | null | undefined | (string | null | undefined)[];
const W = '[\\p{L}\\p{N}_]';   // Python's \w on str
// Python's \s on str (JavaScript's \s differs by U+FEFF and U+001C to U+001F).
const SPACE = /[ \t\n\r\f\v\u001c-\u001f\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+/g;
const map = <T>(m: Record<string, T>, k: string): T | undefined => (Object.prototype.hasOwnProperty.call(m, k) ? m[k] : undefined);

export function normText(text: Text): string {
  if (text == null) return '';
  const s = Array.isArray(text) ? text.filter(Boolean).map(String).join(' ; ') : String(text);
  return s.normalize('NFKC').toLowerCase().replace(/\u2019/g, "'").replace(/\u00ad/g, '').replace(SPACE, ' ');
}
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
const cache = new Map<string, RegExp>();
function rx(kw: string, global = false): RegExp {
  const key = (global ? 'g' : '') + kw;
  let r = cache.get(key);
  if (!r) {
    const pat = kw.startsWith('=') ? `(?<!${W})${escape(kw.slice(1))}(?!${W})` : kw.startsWith('~') ? escape(kw.slice(1)) : `(?<!${W})${escape(kw)}`;
    r = new RegExp(pat, global ? 'gu' : 'u');
    cache.set(key, r);
  }
  return r;
}
// A keyword can only match where its literal text occurs: test that first (cheap), then the word-boundary pattern.
const lit = (kw: string) => (kw.startsWith('=') || kw.startsWith('~') ? kw.slice(1) : kw);
const has = (t: string, kw: string) => t.includes(lit(kw)) && (kw.startsWith('~') || rx(kw).test(t));
const hits = (t: string, keywords: readonly string[]) => keywords.filter((k) => has(t, k));
const anyHit = (t: string, keywords: readonly string[]) => keywords.some((k) => has(t, k));

function labels(src: Text): string[] {
  if (!src || (Array.isArray(src) && !src.length)) return [];
  const parts = Array.isArray(src) ? src : String(src).split(/[ \t\n\r\f\v]*[;|][ \t\n\r\f\v]*/);
  return parts.filter((p) => p && String(p).trim()).map((p) => normText(p as string).trim());
}

export function policyArea(text: Text, srcCategory?: Text): Coded {
  for (const lab of labels(srcCategory)) {
    const code = map(D.SRC_CATEGORY_MAP as Record<string, string | null>, lab);
    if (code) return [code, 'source_field'];
  }
  const t = normText(text);
  if (!t) return ['not_coded', 'not_coded'];
  let best: string | null = null, bestN = 0;
  for (const code of D.POLICY_ORDER) {
    const n = hits(t, map(D.POLICY_KEYWORDS as Record<string, readonly string[]>, code) ?? []).length;
    if (n > bestN) { best = code; bestN = n; }
  }
  return best ? [best, 'rule'] : ['not_coded', 'not_coded'];
}

export function functionOf(text: Text): Coded {
  const t = normText(text);
  if (!t) return ['not_coded', 'not_coded'];
  for (const code of D.FUNCTION_ORDER) if (anyHit(t, map(D.FUNCTION_KEYWORDS as Record<string, readonly string[]>, code) ?? [])) return [code, 'rule'];
  return ['not_coded', 'not_coded'];
}

const LEARNING = new Set<string>(D.LEARNING_FAMILIES);
function technologyBase(text: Text): Coded {
  const full = normText(text);
  if (!full) return ['not_stated', 'not_coded'];
  let t = full;
  for (const neg of D.NEGATED_LEARNING) t = t.split(neg).join(' ');
  const fired = D.TECHNOLOGY_PRECEDENCE.filter((c) => anyHit(c === 'rule_based' ? full : t, map(D.TECHNOLOGY_KEYWORDS as Record<string, readonly string[]>, c) ?? []));
  if (!fired.length) return ['not_stated', 'not_coded'];
  if (fired.includes('rule_based') && fired.some((c) => LEARNING.has(c))) return ['mixed', 'rule'];
  return [fired[0]!, 'rule'];
}
// The pooled keyword 'llama' (the LLaMA model family) is also a very common Spanish verb form. For Spanish text those
// word forms are masked first ("LLaMA 2", "Llama-3", "LlamaIndex" are kept). Other languages are unaffected.
const PY_FALSE_FRIEND_ES = '(?<!\\w)llama(?:s|n|r|do|da|dos|das|mos|ndo|miento|mientos|tiv\\w*)?(?![\\w-]|\\s?\\d)';
const FALSE_FRIENDS: Record<string, RegExp[]> = { es: [new RegExp(`(?<!${W})llama(?:s|n|r|do|da|dos|das|mos|ndo|miento|mientos|tiv${W}*)?(?![\\p{L}\\p{N}_-]|[ \\t\\n\\r\\f\\v\\u00a0]?\\p{Nd})`, 'gu')] };
export function technology(text: Text, lang?: string | null): Coded {
  const guards = FALSE_FRIENDS[(lang ?? '').toLowerCase().slice(0, 2)];
  if (!guards) return technologyBase(text);
  let t = normText(text);
  for (const g of guards) t = t.replace(g, ' ');
  return technologyBase(t);
}

// Negators looked for in the 30 characters BEFORE a "fully automated" keyword ("is not fully automated").
const PY_NEGATORS = '(?<!\\w)(geen|niet|nooit|no|not|never|non|pas|aucun|aucune|jamais|kein|keine|keiner|nicht|nie|sin|ningún|ninguna|nunca|sem|não|nessun|nessuna|ei|eivät|inte|ingen|inga|aldrig|ikke|aldri)(?!\\w)';
const NEGATORS = new RegExp(PY_NEGATORS.replace(/\\w/g, W), 'u');
// The two patterns above are written out for JavaScript; refuse to run if the research module's patterns have changed.
if (D.NEGATORS !== PY_NEGATORS || D.FALSE_FRIENDS.es.length !== 1 || D.FALSE_FRIENDS.es[0] !== PY_FALSE_FRIEND_ES || Object.keys(D.FALSE_FRIENDS).length !== 1) {
  throw new Error('derive.ts: the negator or false-friend patterns in derive-data.ts changed; port them to JavaScript in derive.ts');
}
export function automationLevel(text: Text): Coded {
  const t = normText(text);
  if (!t) return ['not_stated', 'not_coded'];
  if (anyHit(t, D.AUTOMATION_NEG_FULL)) return ['human_decides_with_support', 'rule'];
  if (anyHit(t, D.AUTOMATION_NO_DECISION)) return ['no_decision_about_individuals', 'rule'];
  let plain = 0, negated = 0;
  for (const kw of D.AUTOMATION_FULL) {
    if (!t.includes(lit(kw))) continue;
    for (const m of t.matchAll(rx(kw, true))) {
      const before = Array.from(t.slice(0, m.index)).slice(-30).join('');
      if (NEGATORS.test(before)) negated++; else plain++;
    }
  }
  if (plain) return ['fully_automated_decision', 'rule'];
  if (negated || anyHit(t, D.AUTOMATION_HUMAN)) return ['human_decides_with_support', 'rule'];
  return ['not_stated', 'not_coded'];
}

export function status(src: string | null | undefined): string {
  if (!src) return 'not_stated';
  return map(D.STATUS_MAP as Record<string, string>, normText(src).trim()) ?? 'not_stated';
}
/** status() on the exact label; else the first matching free-text rule; else not_stated. */
export function statusFromText(src: string | null | undefined): string {
  const code = status(src);
  if (code !== 'not_stated' || !src) return code;
  const t = normText(src);
  for (const [sub, c] of D.STATUS_TEXT_RULES) if (t.includes(sub)) return c;
  return 'not_stated';
}

export function developerType(text: Text, hasExternalName?: boolean | null): string {
  const t = normText(text);
  const inh = !!t && anyHit(t, D.IN_HOUSE_KEYWORDS);
  if (inh && hasExternalName) return 'mixed';
  if (inh) return 'in_house';
  if (hasExternalName) return 'external';
  return 'not_stated';
}

export function functionFromLabel(label: Text): Coded | null {
  for (const lab of labels(label)) { const code = map(D.SRC_FUNCTION_MAP as Record<string, string | null>, lab); if (code) return [code, 'source_field']; }
  return null;
}
export function technologyFromLabel(label: Text): Coded | null {
  for (const lab of labels(label)) { const code = map(D.SRC_TECHNOLOGY_MAP as Record<string, string | null>, lab); if (code) return [code, 'source_field']; }
  return null;
}
export function technologyFromLabelSet(labs: (string | null | undefined)[] | null | undefined): Coded | null {
  const fired = new Set<string>();
  for (const lab of labs ?? []) { const code = map(D.SRC_TECHNOLOGY_MAP as Record<string, string | null>, normText(lab).trim()); if (code) fired.add(code); }
  if (!fired.size) return null;
  if (fired.has('rule_based') && [...fired].some((c) => LEARNING.has(c))) return ['mixed', 'source_field'];
  for (const c of D.TECHNOLOGY_PRECEDENCE) if (fired.has(c)) return [c, 'source_field'];
  return null;
}
