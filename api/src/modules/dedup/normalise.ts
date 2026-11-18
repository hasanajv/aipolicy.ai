// Deterministic normalisation and similarity for the deduplication engine (M4.9; docs/DEDUPLICATION.md). Pure functions,
// no AI, no network, the same result on every engine (nothing here depends on pg_trgm).
//
//   foldText        lower case, accents removed, special letters spelled out (ß → ss, æ → ae, ø → o, ł → l …), Greek and
//                   Cyrillic transliterated to Latin, every other character a space
//   titleKey        foldText without stop words of 13 languages (en fr de es it nl pt sv da no fi pl cs): "Loi relative à
//                   l'intelligence artificielle" and "Loi intelligence artificielle" give the same key
//   nameKey         titleKey without legal-form words (Ltd, GmbH, S.A., S.p.A., Oy, AB, Sp. z o.o. …) and without bracketed
//                   parts, tokens sorted: word order and legal form do not separate two organisations' names
//   acronymOf       initials of the significant words ("State Board of Elections" → sbe)
//   urlKey          scheme and host lower case, no "www.", no trailing slash, no tracking parameters; the fragment is kept
//                   only when it names a record ("#record=…") — the Register's convention
//   identifierKey   an official identifier compared without spaces, punctuation or case (CELEX, ELI, gazette and notice
//                   numbers, docket numbers)
//   trigramSim      similarity of the trigram sets (the pg_trgm definition, computed here)
//   tokenJaccard    share of tokens in common
//   dateDistanceDays  distance of two partial dates (YYYY, YYYY-MM, YYYY-MM-DD), or null

const SPECIAL: Record<string, string> = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ı: 'i', ħ: 'h', ŧ: 't', ŋ: 'n', ĸ: 'k' };
const CYRILLIC: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', ґ: 'g', д: 'd', ђ: 'dj', е: 'e', ё: 'e', є: 'ye', ж: 'zh', з: 'z', ѕ: 'dz', и: 'i', і: 'i', ї: 'yi', й: 'y', ј: 'j', к: 'k', л: 'l', љ: 'lj',
  м: 'm', н: 'n', њ: 'nj', о: 'o', п: 'p', р: 'r', с: 's', т: 't', ћ: 'c', ќ: 'k', у: 'u', ў: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', џ: 'dz', ш: 'sh', щ: 'shch', ъ: '', ы: 'y',
  ь: '', э: 'e', ю: 'yu', я: 'ya', ѓ: 'g',
};
const GREEK: Record<string, string> = {
  α: 'a', β: 'v', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'i', θ: 'th', ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'x', ο: 'o', π: 'p', ρ: 'r', σ: 's', ς: 's', τ: 't', υ: 'y', φ: 'f',
  χ: 'ch', ψ: 'ps', ω: 'o',
};

/** Lower case, accents removed, special letters spelled out, Greek and Cyrillic in Latin letters, everything else a space. */
export function foldText(s: string | null | undefined): string {
  if (!s) return '';
  let t = String(s).toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '');
  t = t.replace(/[ßæœøłđðþıħŧŋĸ]/g, (c) => SPECIAL[c] ?? c).replace(/[Ѐ-ӿ]/g, (c) => CYRILLIC[c] ?? '').replace(/ου/g, 'ou').replace(/[Ͱ-Ͽ]/g, (c) => GREEK[c] ?? '');
  return t.replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ');
}

/** Short function words of the languages most common in the data: they never separate two titles. */
export const STOP_WORDS = new Set((
  'a an and as at by for from in into of on or the to with ' +                                       // en
  'au aux d de des du en et l la le les par pour sur un une dans relatif relative relatifs relatives ' + // fr
  'am an auf aus bei das dem den der des die ein eine einer eines fur im in mit uber und vom von zu zum zur ' + // de
  'al con del el en la las lo los para por sobre un una y e o ' +                                    // es
  'agli al alla alle allo ai col dei del della delle dello di gli il nei nel nella per sui sul sulla tra ' + // it
  'de den der een en het in op over te van voor met bij ' +                                          // nl
  'ao aos as da das de do dos e em na nas no nos o os para pela pelo por um uma ' +                  // pt
  'av en ett for i med och om pa till ' +                                                              // sv
  'af og pa til ved ' +                                                                                // da / no
  'ja tai sek ' +                                                                                       // fi
  'i w z na do dla oraz o ze ' +                                                                       // pl
  'a v ve z ze na do pro'                                                                              // cs
).split(' ').filter(Boolean));

/** Legal-form words of organisation names in many languages (compared after folding; multi-word forms are joined). */
export const LEGAL_FORMS = new Set((
  'inc incorporated corp corporation co company ltd limited llc llp lp plc pty pte ' +
  'gmbh ag kg kgaa ug ev mbh se ' + 'sa sas sasu sarl sca snc scs eurl ' + 'srl spa sapa scarl ' + 'sl slu sau ' + 'lda ltda ' + 'bv nv vof cv ' +
  'ab hb kb asa as aps is ' + 'oy oyj ' + 'sp zoo spzoo z o o ' + 'sro as vos ' + 'kft zrt nyrt bt ' + 'doo dd ad ood eood ' + 'oao zao pao ooo ' + 'kk gk ' + 'bhd sdn tbk pt'
).split(' ').filter(Boolean));

const tokens = (s: string) => s.split(' ').filter(Boolean);

/** A title compared without case, accents, punctuation and short function words (13 languages). */
export function titleKey(s: string | null | undefined): string {
  const t = tokens(foldText(s)).filter((w) => !STOP_WORDS.has(w));
  return t.join(' ');
}

/** An organisation's name compared without legal form, brackets, function words or word order. */
export function nameKey(s: string | null | undefined): string {
  const noBrackets = String(s ?? '').replace(/\([^)]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' ');
  // Spaced legal forms ("S. p. A.", "Sp. z o.o.") fold to separate letters: join single letters first.
  const folded = foldText(noBrackets).replace(/\b([a-z]) (?=[a-z]\b)/g, '$1');
  return [...new Set(tokens(folded).filter((w) => !STOP_WORDS.has(w) && !LEGAL_FORMS.has(w)))].sort().join(' ');
}

/** Initials of the significant words, or null for fewer than three. */
export function acronymOf(s: string | null | undefined): string | null {
  const w = tokens(foldText(String(s ?? '').replace(/\([^)]*\)/g, ' '))).filter((x) => !STOP_WORDS.has(x) && !LEGAL_FORMS.has(x) && !/^\d+$/.test(x));
  return w.length >= 3 ? w.map((x) => x[0]).join('') : null;
}

const TRACKING = /^(utm_[a-z]+|fbclid|gclid|mc_cid|mc_eid|ref|source)$/i;
/** An address compared without the differences that do not change what it points to. */
export function urlKey(u: string | null | undefined): string | null {
  if (!u) return null;
  let url: URL;
  try { url = new URL(String(u).trim()); } catch { return null; }
  if (!/^https?:$/.test(url.protocol)) return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  const params = [...url.searchParams.entries()].filter(([k]) => !TRACKING.test(k)).sort(([a], [b]) => a.localeCompare(b));
  const q = params.length ? '?' + params.map(([k, v]) => `${k}=${v}`).join('&') : '';
  const frag = /^#(record|id|entry)=/i.test(url.hash) ? url.hash : '';
  const path = url.pathname.replace(/\/+$/, '') || '';
  return `${host}${path}${q}${frag}`;
}
/** The host of an address without "www." (organisations' websites). */
export function hostOf(u: string | null | undefined): string | null {
  if (!u) return null;
  try { const h = new URL(/^https?:\/\//i.test(String(u)) ? String(u) : `https://${u}`).hostname.toLowerCase().replace(/^www\./, ''); return h.includes('.') ? h : null; } catch { return null; }
}

/** An official identifier compared without spaces, punctuation or case. Null when too short to identify anything. */
export function identifierKey(s: string | null | undefined): string | null {
  const k = foldText(s).replace(/ /g, '');
  return k.length >= 4 && /\d/.test(k) ? k : null;
}

/** Identifiers a legal record's official address carries: CELEX numbers and ELI paths. */
export function identifiersInUrl(u: string | null | undefined): { scheme: string; value: string }[] {
  if (!u) return [];
  const out: { scheme: string; value: string }[] = [];
  const s = decodeURIComponentSafe(String(u));
  const celex = /celex[:=]\s*([0-9][0-9a-z()]{6,20})/i.exec(s);
  if (celex) out.push({ scheme: 'celex', value: celex[1]!.toUpperCase() });
  const eli = /\/eli\/([^?#]+)/i.exec(s);
  if (eli) out.push({ scheme: 'eli', value: eli[1]!.replace(/\/+$/, '').toLowerCase() });
  return out;
}
function decodeURIComponentSafe(s: string) { try { return decodeURIComponent(s); } catch { return s; } }

/** The trigram set of a text as pg_trgm builds it (each word padded with two spaces before and one after). */
function trigrams(s: string): Set<string> {
  const out = new Set<string>();
  for (const w of tokens(s)) {
    const p = `  ${w} `;
    for (let i = 0; i + 3 <= p.length; i++) out.add(p.slice(i, i + 3));
  }
  return out;
}
/** Trigram similarity in [0, 1] (shared trigrams / all trigrams), computed on already normalised text. */
export function trigramSim(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const A = trigrams(a), B = trigrams(b);
  let n = 0;
  for (const t of A) if (B.has(t)) n++;
  const u = A.size + B.size - n;
  return u ? n / u : 0;
}
/** Share of tokens in common, in [0, 1]. */
export function tokenJaccard(a: string, b: string): number {
  const A = new Set(tokens(a)), B = new Set(tokens(b));
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const t of A) if (B.has(t)) n++;
  return n / (A.size + B.size - n);
}

/** A partial date (YYYY, YYYY-MM, YYYY-MM-DD at the start of the text) as a day number and its precision, or null. */
export function partialDate(s: string | null | undefined): { day: number; precision: 'year' | 'month' | 'day' } | null {
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?/.exec(String(s ?? '').trim());
  if (!m) return null;
  const y = Number(m[1]); if (y < 1900 || y > 2100) return null;
  const mo = m[2] ? Number(m[2]) : 7, d = m[3] ? Number(m[3]) : (m[2] ? 15 : 1);
  return { day: Math.floor(Date.UTC(y, mo - 1, d) / 864e5), precision: m[3] ? 'day' : m[2] ? 'month' : 'year' };
}
/** Distance in days between two partial dates (a year-only date counts as its middle), or null when either is missing. */
export function dateDistanceDays(a: string | null | undefined, b: string | null | undefined): number | null {
  const x = partialDate(a), y = partialDate(b);
  if (!x || !y) return null;
  return Math.abs(x.day - y.day);
}

/** Tokens of a text worth blocking on: not a stop word, at least three characters (or a number). */
export function blockingTokens(s: string): string[] {
  return [...new Set(tokens(s).filter((w) => w.length >= 3 || /^\d{2,}$/.test(w)))];
}
