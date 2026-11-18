// Change detection, pure text functions (M4.8; docs/CHANGE-DETECTION.md). No database, no network, no AI.
//
//   paragraphs     the extracted text split into paragraphs (the extractors write one block per line)
//   fingerprints   12 hex characters per paragraph (sha256 of the normalised paragraph), concatenated: compact, and not
//                  a copy of the text, so it is kept for every version whatever the licence
//   diff           paragraph-level diff of two fingerprint lists (Myers, `diff` package) stored as hunks
//   quotations     the evidence layer's own normalisation (case, whitespace, quote marks, dashes)
//   dates/numbers  dates written in the common forms of the main languages of the sources (ISO, d.m.y, d/m/y,
//                  "1 August 2024", "1er août 2024", "1. August 2024", "1 de agosto de 2024" …) at the precision written
import crypto from 'node:crypto';
import { diffArrays } from 'diff';
import { normaliseForQuote } from '../evidence/vocab.js';

export const MAX_PARAGRAPHS = 20_000;
export const FP_LEN = 12;
const PASSAGE_MAX = 600;

export function paragraphsOf(text: string | null | undefined): string[] {
  if (!text) return [];
  const out: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const p = line.replace(/\s+/g, ' ').trim();
    if (p.length > 1) out.push(p);
    if (out.length >= MAX_PARAGRAPHS) break;
  }
  return out;
}
export const fingerprint = (p: string) => crypto.createHash('sha256').update(normaliseForQuote(p)).digest('hex').slice(0, FP_LEN);
export const fingerprintsOf = (paras: string[]) => paras.map(fingerprint);
export const packFp = (fp: string[]) => fp.join('');
export function unpackFp(s: string | null | undefined): string[] | null {
  if (!s || s.length % FP_LEN !== 0 || !/^[0-9a-f]*$/.test(s)) return null;
  const out: string[] = [];
  for (let i = 0; i < s.length; i += FP_LEN) out.push(s.slice(i, i + FP_LEN));
  return out;
}

export interface Hunk { a: number; b: number; del: number; add: number; del_text?: string[]; add_text?: string[] }
export interface DiffStats { old_paragraphs: number; new_paragraphs: number; unchanged: number; removed: number; added: number }
const cap = (s: string, n = 400) => (s.length > n ? `${s.slice(0, n)}…` : s);

/**
 * Paragraph-level diff. Hunks give the position in the old (a) and new (b) list and how many paragraphs were removed and
 * added; the paragraph texts (capped, at most 20 per hunk and 60 hunks) only when `keepText` (the licence permits a copy)
 * and the texts are known.
 */
export function diffParagraphs(oldFp: string[], newFp: string[], o: { oldParas?: string[] | null; newParas?: string[] | null; keepText?: boolean } = {}): { hunks: Hunk[]; stats: DiffStats } {
  const parts = diffArrays(oldFp, newFp);
  const hunks: Hunk[] = [];
  let a = 0, b = 0, unchanged = 0, removed = 0, added = 0;
  let cur: Hunk | null = null;
  for (const p of parts) {
    const n = p.count ?? p.value.length;
    if (!p.added && !p.removed) { if (cur) { hunks.push(cur); cur = null; } a += n; b += n; unchanged += n; continue; }
    cur ??= { a, b, del: 0, add: 0 };
    if (p.removed) {
      if (o.keepText && o.oldParas) (cur.del_text ??= []).push(...o.oldParas.slice(a, a + n).slice(0, Math.max(0, 20 - (cur.del_text?.length ?? 0))).map((x) => cap(x)));
      cur.del += n; a += n; removed += n;
    } else {
      if (o.keepText && o.newParas) (cur.add_text ??= []).push(...o.newParas.slice(b, b + n).slice(0, Math.max(0, 20 - (cur.add_text?.length ?? 0))).map((x) => cap(x)));
      cur.add += n; b += n; added += n;
    }
  }
  if (cur) hunks.push(cur);
  return { hunks: hunks.slice(0, 60), stats: { old_paragraphs: oldFp.length, new_paragraphs: newFp.length, unchanged, removed, added } };
}

/** Indices of the new paragraphs that are not in the old version (by fingerprint). */
export function addedParagraphs(oldFp: string[] | null, newParas: string[]): number[] {
  const old = new Set(oldFp ?? []);
  return newParas.map((p, i) => (old.has(fingerprint(p)) ? -1 : i)).filter((i) => i >= 0);
}

// ------------------------------------------------------------------ quotations and values
export function containsQuote(text: string, quote: string): boolean {
  const q = normaliseForQuote(quote);
  return !!q && normaliseForQuote(text).includes(q);
}
const words = (s: string) => new Set(normaliseForQuote(s).replace(/[^\p{L}\p{N} ]+/gu, ' ').split(' ').filter((w) => w.length > 2));
/** The paragraph closest to a passage (share of the passage's words it contains); null below `min`. */
export function closestParagraph(paras: string[], passage: string, min = 0.35): { text: string; index: number; score: number } | null {
  const w = words(passage);
  if (!w.size) return null;
  let best: { text: string; index: number; score: number } | null = null;
  paras.forEach((p, index) => {
    const pw = words(p);
    let hit = 0; for (const x of w) if (pw.has(x)) hit++;
    const score = hit / w.size;
    if (score >= min && (!best || score > best.score)) best = { text: p, index, score };
  });
  return best;
}
/** The paragraph that contains a passage (or its closest one), capped for storage as evidence. */
export function paragraphWith(paras: string[], passage: string): string | null {
  const hit = paras.find((p) => containsQuote(p, passage));
  return hit ? cap(hit, PASSAGE_MAX) : null;
}
export const passage = (s: string | null | undefined) => (s ? cap(s.replace(/\s+/g, ' ').trim(), PASSAGE_MAX) : null);

// ------------------------------------------------------------------ dates
const MONTHS: Record<string, number> = {};
const addMonths = (names: string[]) => names.forEach((n, i) => n.split('|').forEach((x) => { MONTHS[x] = i + 1; }));
addMonths(['january|jan', 'february|feb', 'march|mar', 'april|apr', 'may', 'june|jun', 'july|jul', 'august|aug', 'september|sep|sept', 'october|oct', 'november|nov', 'december|dec']);   // en
addMonths(['janvier', 'février|fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août|aout', 'septembre', 'octobre', 'novembre', 'décembre|decembre']);   // fr
addMonths(['januar|jänner', 'februar', 'märz|maerz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember']);   // de
addMonths(['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre|setiembre', 'octubre', 'noviembre', 'diciembre']);   // es
addMonths(['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre']);   // it
addMonths(['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december']);   // nl
addMonths(['janeiro', 'fevereiro', 'março|marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']);   // pt
const MONTH_RE = Object.keys(MONTHS).sort((x, y) => y.length - x.length).join('|');
const pad = (n: number) => String(n).padStart(2, '0');
const valid = (y: number, m: number, d?: number) => y >= 1900 && y <= 2100 && m >= 1 && m <= 12 && (d == null || (d >= 1 && d <= 31));

export interface FoundDate { value: string; at: number; text: string }
/** Every date written in a text, at the precision written (YYYY-MM-DD or YYYY-MM), in order. */
export function datesIn(text: string): FoundDate[] {
  const out: FoundDate[] = [];
  const t = text.toLowerCase();
  const push = (y: number, m: number, d: number | null, at: number, s: string) => { if (valid(y, m, d ?? undefined)) out.push({ value: d ? `${y}-${pad(m)}-${pad(d)}` : `${y}-${pad(m)}`, at, text: s }); };
  for (const x of t.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) push(+x[1]!, +x[2]!, +x[3]!, x.index!, x[0]);
  for (const x of t.matchAll(/\b(\d{1,2})[./](\d{1,2})[./](\d{4})\b/g)) push(+x[3]!, +x[2]!, +x[1]!, x.index!, x[0]);   // d.m.y, d/m/y (European order)
  const dm = new RegExp(`\\b(\\d{1,2})(?:er|st|nd|rd|th|\\.|º|°)?\\s+(?:de\\s+|of\\s+)?(${MONTH_RE})\\.?\\s+(?:de\\s+|del\\s+)?(\\d{4})\\b`, 'gu');
  for (const x of t.matchAll(dm)) push(+x[3]!, MONTHS[x[2]!]!, +x[1]!, x.index!, x[0]);
  const md = new RegExp(`\\b(${MONTH_RE})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, 'gu');   // "August 1, 2024"
  for (const x of t.matchAll(md)) push(+x[3]!, MONTHS[x[1]!]!, +x[2]!, x.index!, x[0]);
  const my = new RegExp(`(?<![\\d.]\\s?)\\b(${MONTH_RE})\\s+(?:de\\s+)?(\\d{4})\\b`, 'gu');   // "August 2024"
  for (const x of t.matchAll(my)) if (!out.some((d) => x.index! >= d.at && x.index! < d.at + d.text.length)) push(+x[2]!, MONTHS[x[1]!]!, null, x.index!, x[0]);
  return out.sort((a, b) => a.at - b.at).filter((d, i, all) => i === 0 || !(d.at >= all[i - 1]!.at && d.at < all[i - 1]!.at + all[i - 1]!.text.length));
}
const DATE_VALUE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
export const isDateValue = (v: unknown): v is string => typeof v === 'string' && DATE_VALUE.test(v);
/** A recorded date (YYYY, YYYY-MM or YYYY-MM-DD) appears in the text at its own precision. */
export function dateInText(text: string, value: string): boolean {
  const ds = datesIn(text).map((d) => d.value);
  if (value.length === 4) return ds.some((d) => d.startsWith(value)) || new RegExp(`\\b${value}\\b`).test(text);
  return ds.some((d) => d === value || d.startsWith(`${value}-`));
}
/** The claimed value appears in the text: a date by its date forms, anything else as a normalised phrase. */
export function valueInText(text: string, value: string): boolean {
  const v = value.trim();
  if (!v) return false;
  if (DATE_VALUE.test(v)) return dateInText(text, v);
  return containsQuote(text, v.replace(/\s*\(original title:[^)]*\)\s*$/i, ''));
}

// ------------------------------------------------------------------ instrument numbers
/** Numbers that identify an instrument: 2024/1689, (EU) 2016/679, No. 12-2023, S.B. 1047, BOE-A-2023-12345, c. 12. */
export function instrumentNumbers(s: string): string[] {
  const out = new Set<string>();
  for (const m of s.matchAll(/\b(\d{4}\/\d{1,5}|\d{1,5}\/\d{4})\b/g)) out.add(m[1]!);
  for (const m of s.matchAll(/\b([A-Z]{1,3}\.?\s?[A-Z]?\.?\s?\d{2,5})\b/g)) if (/\d/.test(m[1]!) && /[A-Z]/.test(m[1]!)) out.add(m[1]!.replace(/[\s.]/g, ''));
  for (const m of s.matchAll(/\b(?:no\.?|nr\.?|n[°º]|núm\.?|nº)\s?(\d{1,5}[-/]\d{2,4})\b/gi)) out.add(m[1]!);
  for (const m of s.matchAll(/\b(BOE-[A-Z]-\d{4}-\d+|\d{4}\s?c\.\s?\d+)\b/g)) out.add(m[1]!.replace(/\s/g, ''));
  return [...out];
}
