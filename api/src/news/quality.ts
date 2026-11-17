// AI Policy News, stage 8: deterministic checks on every generated article, before any person or second AI sees it.
// A check fails with severity "block" (the article cannot be approved until it is fixed), "review" (an editor must
// look) or "info". A second AI review is only requested for risky or uncertain articles (write.ts).
import { quoteIn, unknownNumbers, normalise } from '../ai/grounding.js';
import { tokens, similarity } from './stages.js';

export interface Check { id: string; ok: boolean; severity: 'block' | 'review' | 'info'; label: string; detail?: string }
export interface Article { headline: string; subtitle: string; paragraphs: string[]; category: string | null; claims: { text: string; type: string; source: number | null; quote: string | null }[]; event_date: string | null; attributions: number[] }
export interface Evidence { index: number; publisher: string; url: string; text: string; date: string; official: boolean; dated?: boolean }

const words = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
const HYPE = /\b(groundbreaking|game[- ]chang(er|ing)|revolutionar(y|ise|ize)|unprecedented|seismic|bombshell|stunning|jaw-dropping|mind-blowing|landmark moment|in a world where|in today's (rapidly )?(evolving|changing)|ever-evolving|rapidly evolving landscape|delve|tapestry|it is worth noting|it's worth noting|navigat(e|ing) the (complex|evolving)|paradigm shift|cutting-edge|transformative journey|unlock(s|ing)? the (power|potential)|testament to|in conclusion|a new era)\b/i;
const OPENERS = /^(in (an|a) (era|age|world)|as (artificial intelligence|ai) continues|artificial intelligence (is|has) (rapidly|quickly)|the (world|landscape) of ai)/i;

/** Longest run of consecutive words shared with a source (copying check). */
export function longestShared(a: string, b: string) {
  const x = normalise(a).split(' '), y = normalise(b).split(' ');
  if (!x.length || !y.length) return 0;
  const idx = new Map<string, number[]>();
  for (let j = 0; j < y.length - 1; j++) { const k = `${y[j]} ${y[j + 1]}`; const l = idx.get(k) ?? []; l.push(j); idx.set(k, l); }
  let best = 0;
  for (let i = 0; i < x.length - 1; i++) for (const j of idx.get(`${x[i]} ${x[i + 1]}`) ?? []) {
    let n = 0; while (i + n < x.length && j + n < y.length && x[i + n] === y[j + n]) n++;
    if (n > best) best = n;
  }
  return best;
}
function repeatedSentences(ps: string[]) {
  const sents = ps.join(' ').split(/(?<=[.!?])\s+/).map((s) => tokens(s)).filter((t) => t.size >= 5);
  let n = 0;
  for (let i = 0; i < sents.length; i++) for (let j = i + 1; j < sents.length; j++) if (similarity(sents[i]!, sents[j]!) >= 0.8) n++;
  return n;
}
const DATE = /\b(\d{1,2} (January|February|March|April|May|June|July|August|September|October|November|December)( \d{4})?|(January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}(, \d{4})?)\b/g;
const monthDay = (s: string) => { const m = s.match(/(\d{1,2}) ([A-Z][a-z]+)|([A-Z][a-z]+) (\d{1,2})/); return m ? `${(m[2] ?? m[3])!.toLowerCase()} ${Number(m[1] ?? m[4])}` : s.toLowerCase(); };
/** Day-and-month forms of every date in a text ("july 17"), whatever way it was written. Also used by intel/verify.ts. */
export function dateForms(text: string) {
  const out = new Set<string>();
  for (const m of text.matchAll(DATE)) out.add(monthDay(m[0]));
  for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) out.add(`${['january','february','march','april','may','june','july','august','september','october','november','december'][Number(m[2]) - 1]} ${Number(m[3])}`);
  for (const m of text.matchAll(/\b(\d{1,2})[./](\d{1,2})[./](\d{4})\b/g)) out.add(`${['january','february','march','april','may','june','july','august','september','october','november','december'][Number(m[2]) - 1]} ${Number(m[1])}`);
  return out;
}

export function checkArticle(a: Article, ev: Evidence[], opts: { minWords: number; maxWords: number; categories: string[]; recentHeadlines: string[]; today?: string }): { ok: boolean; checks: Check[]; words: number } {
  const body = a.paragraphs.join('\n\n');
  const all = [a.headline, a.subtitle, body].join(' ');
  const n = words(body).length;
  // A publication date the publisher gave (feed or page metadata) counts as known; a crawl time never does.
  const texts = ev.map((e) => (e.dated === false ? e.text : `${e.text}\n${e.date}`));
  const checks: Check[] = [];
  const add = (id: string, ok: boolean, severity: Check['severity'], label: string, detail?: string) => checks.push({ id, ok, severity, label, detail: ok ? undefined : detail });

  add('length', n >= opts.minWords - 20 && n <= opts.maxWords + 30, 'block', `Length ${opts.minWords}–${opts.maxWords} words`, `${n} words`);
  if (n >= opts.minWords - 20 && n <= opts.maxWords + 30) add('length_exact', n >= opts.minWords && n <= opts.maxWords, 'info', 'Within the exact word range', `${n} words`);
  const h = a.headline.trim();
  add('headline', h.length >= 30 && h.length <= 110 && !/[!?]$/.test(h) && h !== h.toUpperCase() && !HYPE.test(h), 'review', 'Headline: 30–110 characters, no question, exclamation or hype', `"${h}" (${h.length} characters)`);
  add('subtitle', a.subtitle.length >= 40 && a.subtitle.length <= 260, 'review', 'Subtitle of 40–260 characters', `${a.subtitle.length} characters`);
  const hype = all.match(HYPE)?.[0] ?? (OPENERS.test(a.paragraphs[0] ?? '') ? 'generic opening' : null);
  add('tone', !hype, 'review', 'No promotional or generic AI phrasing', hype ? `"${hype}"` : undefined);

  // Facts: every factual claim and official statement must quote its source word for word.
  const factual = a.claims.filter((c) => ['fact', 'official_statement'].includes(c.type));
  const unsupported = factual.filter((c) => c.source == null || !quoteIn(c.quote, texts[c.source] ?? ''));
  add('claims_quoted', factual.length > 0 && unsupported.length === 0, 'block', 'Every factual claim is quoted from its source',
    !factual.length ? 'No factual claim is tied to a source' : `${unsupported.length} of ${factual.length} not found in the source: ${unsupported.slice(0, 3).map((c) => `"${c.text.slice(0, 80)}"`).join('; ')}`);
  const nums = unknownNumbers(all, texts);
  add('numbers', !nums.length, 'block', 'Every number appears in a source', `Not in any source: ${nums.join(', ')}`);
  const known = new Set(texts.flatMap((t) => [...dateForms(t)]));
  const badDates = [...dateForms(all)].filter((d) => !known.has(d));
  add('dates', !badDates.length, 'block', 'Every date appears in a source', `Not in any source: ${badDates.join(', ')}`);
  // An announced future event (a summit, a deadline) is fine when a source gives that date; an invented one is not.
  if (a.event_date && opts.today && a.event_date > opts.today) {
    const [y, m, d] = a.event_date.split('-').map(Number);
    const form = `${['january','february','march','april','may','june','july','august','september','october','november','december'][m! - 1]} ${d}`;
    add('event_date', known.has(form) || texts.some((t) => t.includes(a.event_date!)), 'block', 'A future event date is stated by a source', `${a.event_date} (${y})`);
  }

  // Attribution: the article names at least one of its sources, and every quoted source is listed.
  const named = ev.filter((e) => normalise(all).includes(normalise(e.publisher).replace(/^the /, '').slice(0, 40)));
  add('attribution', named.length > 0 || /\baccording to\b|\bsaid\b|\bannounced\b|\bstated\b/i.test(body), 'review', 'Information is attributed to its sources', 'No source or institution is named in the text');
  add('references', a.attributions.length > 0 && a.attributions.every((i) => i >= 0 && i < ev.length), 'block', 'Source references are present and valid', `${a.attributions.length} references`);

  // Originality: no long runs copied from a source; no near-repeat of a recent headline; no repeated sentences.
  const copied = Math.max(0, ...texts.map((t) => longestShared(body, t)));
  add('copying', copied < 18, copied >= 30 ? 'block' : 'review', 'No passage copied from a source (fewer than 18 consecutive words)', `${copied} consecutive words match a source`);
  const longQuote = (body.match(/[“"][^”"]{140,}[”"]/) ?? [])[0];
  add('long_quotes', !longQuote, 'review', 'No long quotation', longQuote ? `${longQuote.length} characters` : undefined);
  const rep = repeatedSentences(a.paragraphs);
  add('repetition', rep === 0, 'review', 'No repeated sentences', `${rep} near-identical sentence pair${rep === 1 ? '' : 's'}`);
  const dupe = opts.recentHeadlines.find((x) => similarity(tokens(x), tokens(a.headline)) >= 0.7);
  add('duplicate', !dupe, 'review', 'Not a repeat of a recent article', dupe ? `Close to "${dupe}"` : undefined);
  add('category', !!a.category && opts.categories.includes(a.category), 'block', 'Category is one of the active categories', a.category ?? 'none');
  const blocking = checks.filter((c) => !c.ok && c.severity === 'block');
  return { ok: !blocking.length, checks, words: n };
}
