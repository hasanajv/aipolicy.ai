// AI Policy News, stages 2–4 (no AI calls): normalisation, duplicate detection and clustering, preliminary relevance.
//
//   normalise   language, normalised headline, content fingerprint (64-bit simhash of headline + excerpt)
//   filter      rule-based: promotional, thin, recycled, clickbait, how-to and listicle items are dropped with a reason
//   cluster     same event = same canonical URL, a near-identical fingerprint, strongly overlapping headlines within
//               4 days, or (when embeddings are configured) semantically close headlines across languages
//   pre-score   source credibility, independent sources, official involvement, recency, subject signals. Only stories
//               above the threshold go to the AI assessment, so nothing is paid for an obviously weak candidate.
import crypto from 'node:crypto';
import type { Db } from '../db.js';
import type { Ai } from '../ai/llm.js';
import { guessLanguage } from '../intel/taxonomy.js';
import { COUNTRIES } from '../countries.js';
import { politeGet, robotsAllowed, pageDate } from './web.js';
import type { Fetcher } from './ingest.js';

// ------------------------------------------------------------------ normalisation
const STOP = new Set('the a an and or of to in on for with by from at as is are was were be been its it this that these those new says said will would could after over under into about amid than more most has have had not no their his her ai artificial intelligence introducing introduces introduce welcome announcing announces launches launch blog post read min update updates week weekly newsletter episode podcast video de la le les des et du en el los las y por para un una die der das und von zu mit für il lo gli e di per'.split(' '));
export const tokens = (s: string) => new Set(s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N} ]+/gu, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)));
export function similarity(a: Set<string>, b: Set<string>) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  if (inter < Math.min(2, a.size, b.size)) return 0;   // one shared word never makes the same event
  return inter / Math.min(a.size, b.size);            // overlap coefficient: robust to headlines of different length
}
export const normTitle = (s: string) => [...tokens(s)].sort().join(' ');

/** 64-bit simhash over word shingles, as 16 hex digits. Near-identical texts differ in few bits. */
export function simhash(text: string) {
  const words = text.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N} ]+/gu, ' ').split(/\s+/).filter((w) => w.length > 1);
  const v = new Array(64).fill(0);
  const grams = words.length < 3 ? words : words.slice(0, -2).map((w, i) => `${w} ${words[i + 1]} ${words[i + 2]}`);
  for (const g of grams) {
    const h = crypto.createHash('md5').update(g).digest();
    for (let i = 0; i < 64; i++) v[i] += (h[i >> 3]! >> (i & 7)) & 1 ? 1 : -1;
  }
  let out = 0n;
  for (let i = 0; i < 64; i++) if (v[i] > 0) out |= 1n << BigInt(i);
  return out.toString(16).padStart(16, '0');
}
export function hamming(a: string, b: string) {
  let x = BigInt('0x' + a) ^ BigInt('0x' + b), n = 0;
  while (x) { n += Number(x & 1n); x >>= 1n; }
  return n;
}

// ------------------------------------------------------------------ preliminary filter (per item)
const PROMO = /\b(webinar|sponsored|partner content|advertorial|promo code|coupon|discount|% off|black friday|cyber monday|deal(s)? (of|on)|giveaway|sign up now|register now|free trial|limited time|buy now|press kit)\b/i;
const HOWTO = /^(how to|how do|what is|what are|why you should|here's how|a guide|guide to|the (best|top) \d*|\d+ (best|ways|tips|tricks|hacks|things|tools|apps|prompts|examples|lessons|questions|reasons|ai tools)|top \d+|explained:|everything you need to know|quiz:|watch:|listen:|podcast:|episode \d+)/i;
const CLICKBAIT = /(you won'?t believe|shocking|this one trick|goes viral|mind-?blowing|insane|jaw-?dropping|!{2,}|\?\!)/i;
const RECYCLED = /^(throwback|on this day|from the archive|rewind|recap:|week in review|weekly roundup|this week in|the week in|morning briefing|daily briefing|newsletter:)/i;
const OPINION = /^(opinion|op-ed|commentary|column|editorial|letter|analysis: why|perspective)\s*[:|–-]/i;

export function filterReason(item: { title: string; summary: string | null; published_at: string | Date; source_category?: string | null; url?: string }, maxAgeHours: number, now = Date.now()) {
  const t = item.title.trim();
  // An address that carries an earlier year (…/2024/…, …-2023-…) is an archive page, whatever date it was read on.
  const y = item.url?.match(/[/_-](20\d{2})(?:[/_-]|\.html?)/)?.[1];
  if (y && Number(y) < new Date(now).getUTCFullYear() && Number(y) >= 2000) return 'old';
  const ageH = (now - new Date(item.published_at).getTime()) / 3.6e6;
  if (ageH > maxAgeHours) return 'old';
  if (ageH < -24) return 'future_date';
  if (t.split(/\s+/).length < 4 && (item.summary ?? '').length < 60) return 'thin';
  if (PROMO.test(t) || PROMO.test(item.summary ?? '')) return 'promotional';
  if (HOWTO.test(t)) return 'explainer_or_listicle';
  if (CLICKBAIT.test(t)) return 'clickbait';
  if (RECYCLED.test(t)) return 'recycled';
  if (OPINION.test(t)) return 'opinion';
  return null;
}

/** Stage 2: normalise new items and drop the ones the rules catch. Returns counts. */
/** Items read from a listing page carry the time we read them, not a publication date. Look the date up on the page
 *  itself (robots.txt honoured, at most `limit` pages per cycle); without one the item cannot be shown to be news. */
export async function dateUndated(db: Db, fetcher: Fetcher, limit = 150) {
  const rows = (await db.query<{ id: string; url: string }>(`SELECT id, url FROM news_items WHERE normalised_at IS NULL AND NOT dated
    AND fetched_at > now() - interval '2 days' ORDER BY fetched_at DESC LIMIT $1`, [limit])).rows;
  let dated = 0, undated = 0;
  for (const r of rows) {
    let d: Date | null = null;
    try { if (await robotsAllowed(r.url, fetcher)) { const { res, body } = await politeGet(r.url, fetcher, 'text/html,application/xhtml+xml'); if (res.ok) d = pageDate(body); } } catch { /* stays undated */ }
    if (d) { await db.query(`UPDATE news_items SET published_at = $2, dated = true WHERE id = $1`, [r.id, d.toISOString()]); dated++; }
    else { await db.query(`UPDATE news_items SET filtered = 'undated', normalised_at = now() WHERE id = $1`, [r.id]); undated++; }
  }
  return { checked: rows.length, dated, undated };
}

export async function normaliseItems(db: Db, maxAgeHours: number, ai: Ai | null) {
  const items = (await db.query<{ id: string; title: string; url: string; summary: string | null; published_at: string; language: string | null; source_lang: string | null; category: string | null }>(
    `SELECT i.id, i.title, i.url, i.summary, i.published_at, i.language, s.language AS source_lang, s.category FROM news_items i JOIN news_sources s ON s.id = i.source_id
     WHERE i.normalised_at IS NULL AND i.dated AND i.fetched_at > now() - interval '7 days' ORDER BY i.fetched_at LIMIT 2000`)).rows;   // undated items wait for dateUndated
  let kept = 0, dropped = 0;
  const forEmbedding: { id: string; text: string }[] = [];
  for (const it of items) {
    const reason = filterReason({ ...it, source_category: it.category }, maxAgeHours);
    const lang = it.language ?? guessLanguage(`${it.title} ${it.summary ?? ''}`) ?? it.source_lang ?? null;
    await db.query(`UPDATE news_items SET language = $2, title_norm = $3, fingerprint = $4, filtered = $5, normalised_at = now() WHERE id = $1`,
      [it.id, lang, normTitle(it.title), simhash(`${it.title} ${it.summary ?? ''}`), reason]);
    if (reason) dropped++; else { kept++; forEmbedding.push({ id: it.id, text: it.title }); }
  }
  // Headline embeddings: cheap (a few cents per hundred thousand headlines) and they group the same event across languages.
  let embedded = 0;
  if (ai?.embed && forEmbedding.length) {
    for (let i = 0; i < forEmbedding.length; i += 200) {
      const batch = forEmbedding.slice(i, i + 200);
      try {
        const r = await ai.embed({ task: 'news.embed', texts: batch.map((b) => b.text) });
        for (let k = 0; k < batch.length; k++) await db.query('UPDATE news_items SET embedding = $2 WHERE id = $1', [batch[k]!.id, r.vectors[k]]);
        embedded += batch.length;
      } catch { break; }   // clustering falls back to headlines and fingerprints
    }
  }
  return { normalised: items.length, kept, dropped, embedded };
}

// ------------------------------------------------------------------ clustering
const SAME_EVENT = 0.6, SAME_FINGERPRINT = 6, SAME_MEANING = 0.86;
const cosine = (a: number[], b: number[]) => { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i]! * b[i]!; x += a[i]! ** 2; y += b[i]! ** 2; } return d / (Math.sqrt(x * y) || 1); };

/** Stage 3: attach every kept, unclustered item to the story about the same event, or open a new story. A story that
 *  repeats one already selected, written or published in the last 7 days is marked duplicate (and never sent to the AI). */
export async function clusterItems(db: Db) {
  const items = (await db.query<{ id: string; title: string; url: string; fingerprint: string | null; embedding: number[] | null; source_id: string; published_at: string }>(
    `SELECT id, title, url, fingerprint, embedding, source_id, published_at FROM news_items WHERE story_id IS NULL AND NOT hidden AND filtered IS NULL AND normalised_at IS NOT NULL
       AND fetched_at > now() - interval '7 days' ORDER BY published_at`)).rows;
  if (!items.length) return { clustered: 0, newStories: 0 };
  const known = (await db.query<{ story_id: string; title: string; url: string; fingerprint: string | null; embedding: number[] | null; source_id: string; headline: string | null }>(
    `SELECT n.story_id, n.title, n.url, n.fingerprint, n.embedding, n.source_id, s.headline FROM news_items n JOIN news_stories s ON s.id = n.story_id
     WHERE s.first_seen_at > now() - interval '7 days' AND s.status NOT IN ('rejected','archived')`)).rows;
  type G = { titles: Set<string>[]; prints: string[]; vecs: number[][]; sources: Set<string> };
  const groups = new Map<string, G>();
  const add = (id: string, x: { title: string; fingerprint: string | null; embedding: number[] | null; source_id: string; headline?: string | null }) => {
    const g = groups.get(id) ?? { titles: [], prints: [], vecs: [], sources: new Set() };
    g.titles.push(tokens(x.title)); if (x.headline) g.titles.push(tokens(x.headline));
    if (x.fingerprint) g.prints.push(x.fingerprint); if (x.embedding?.length) g.vecs.push(x.embedding); g.sources.add(x.source_id);
    groups.set(id, g);
  };
  for (const k of known) add(k.story_id, k);
  let newStories = 0;
  for (const it of items) {
    const t = tokens(it.title);
    let best: { id: string; sim: number } | null = null;
    for (const [id, g] of groups) {
      if (g.sources.size === 1 && g.sources.has(it.source_id) && !g.prints.some((p) => it.fingerprint && hamming(p, it.fingerprint) <= 2)) continue;  // a site's own posts are not one event
      let sim = Math.max(0, ...g.titles.map((x) => similarity(t, x)));
      if (it.fingerprint && g.prints.some((p) => hamming(p, it.fingerprint!) <= SAME_FINGERPRINT)) sim = Math.max(sim, 0.95);
      if (it.embedding?.length && g.vecs.length) { const c = Math.max(...g.vecs.map((v) => cosine(v, it.embedding!))); if (c >= SAME_MEANING) sim = Math.max(sim, c); }
      if (sim >= SAME_EVENT && (!best || sim > best.sim)) best = { id, sim };
    }
    let storyId = best?.id;
    if (!storyId) { storyId = (await db.query<{ id: string }>(`INSERT INTO news_stories (status) VALUES ('discovered') RETURNING id`)).rows[0]!.id; newStories++; }
    await db.query('UPDATE news_items SET story_id = $2 WHERE id = $1', [it.id, storyId]);
    add(storyId, it);
  }
  return { clustered: items.length, newStories };
}

/** A newly seen story repeats one the desk already has when its items share a URL or strongly overlap with that
 *  story's headlines. It is marked duplicate, pointing at the original. */
export async function markRepeats(db: Db) {
  const cands = (await db.query<{ id: string }>(`SELECT id FROM news_stories WHERE status = 'discovered' AND first_seen_at > now() - interval '5 days'`)).rows;
  let n = 0;
  for (const c of cands) {
    const mine = (await db.query<{ title: string; url: string }>('SELECT title, url FROM news_items WHERE story_id = $1', [c.id])).rows;
    if (!mine.length) continue;
    const hit = (await db.query<{ id: string; headline: string | null; title: string; url: string }>(`SELECT s.id, s.headline, i.title, i.url FROM news_stories s JOIN news_items i ON i.story_id = s.id
      WHERE s.id <> $1 AND s.status IN ('selected','awaiting_generation','generated','awaiting_verification','approved','scheduled','published')
        AND coalesce(s.published_at, s.selected_at, s.first_seen_at) > now() - interval '7 days'`, [c.id])).rows
      .find((o) => mine.some((m) => m.url === o.url || similarity(tokens(m.title), tokens(o.title)) >= 0.6 || (o.headline && similarity(tokens(m.title), tokens(o.headline)) >= 0.6)));
    if (!hit) continue;
    await db.query(`UPDATE news_stories SET status = 'duplicate', duplicate_of = $2, updated_at = now() WHERE id = $1`, [c.id, hit.id]);
    n++;
  }
  return n;
}

// ------------------------------------------------------------------ pre-score (stage 4)
export interface ScoredItem { title: string; summary: string | null; published_at: string; fetched_at?: string; dated?: boolean; source_id: string; tier: number; category: string | null; grade?: string | null; editorial_relevance?: number }
const OFFICIAL = new Set(['government', 'regulator', 'parliament', 'court', 'multilateral', 'standards', 'hub']);
const SIGNAL: [RegExp, number][] = [
  [/\b(law|act|bill|regulation|regulator|directive|decree|ordinance|executive order|parliament|congress|senate|ministry|minister|commission|court|ruling|lawsuit|fine|ban|sanction|investigation|treaty|agreement|summit|strategy|consultation|guidance|standard|code of practice|export control|antitrust)\b/i, 3],
  [/\b(gesetz|verordnung|loi|ley|legge|lei|wet|ustawa|zakon|ligj|regolamento|reglamento|règlement|ministerium|ministère|ministerio|parlamento|parlement|bundestag|tribunal|gericht)\b/i, 3],
  [/(法|规定|条例|監管|監督|规章|法案|規制|法律|규제|법안|قانون|закон|регулир)/, 3],
  [/\b(safety|alignment|evaluation|benchmark|study|research|paper|scientists|university|breakthrough|model|chip|semiconductor|compute|data cent(er|re)|gpu|robot|agent)\b/i, 1],
  [/\b(jobs|workers|employment|labou?r|education|schools|health|hospital|rights|discrimination|bias|privacy|surveillance|elections|democracy|misinformation|deepfake|children)\b/i, 1],
  [/\b(investment|funding|raises|acquisition|acquire|merger|valuation|ipo|billion)\b/i, 1],
];
const PROMOTIONAL_SOURCE = (i: ScoredItem) => i.category === 'company';

export function preScore(items: ScoredItem[], now = Date.now()) {
  const bySource = new Map<string, ScoredItem>();
  for (const i of items) if (!bySource.has(i.source_id)) bySource.set(i.source_id, i);
  const srcs = [...bySource.values()];
  let score = 0;
  for (const i of srcs) score += i.tier === 1 ? 3 : i.tier === 2 ? 2 : 1;
  if (srcs.some((i) => OFFICIAL.has(i.category ?? ''))) score += 3;
  const independent = srcs.filter((i) => !PROMOTIONAL_SOURCE(i)).length;
  if (independent === 0) score -= 2;                  // only the company's own announcement so far
  const newest = Math.max(...items.map((i) => new Date(i.published_at).getTime()));
  const ageH = (now - newest) / 3.6e6;
  score += ageH < 12 ? 2 : ageH < 36 ? 1 : 0;
  const text = items.map((i) => `${i.title} ${i.summary ?? ''}`).join(' ');
  for (const [re, w] of SIGNAL) if (re.test(text)) score += w;
  // A page without its own date got the time we read it: likely a standing page, not news.
  if (items.every((i) => i.dated === false)) score -= 5;
  score += Math.round(((srcs.reduce((a, i) => a + (i.editorial_relevance ?? 3), 0) / srcs.length) - 3));
  return score;
}

export async function storyItems(db: Db, storyId: string) {
  return (await db.query<ScoredItem & { id: string; url: string; source: string; homepage: string; language: string | null; title_en: string | null; country: string | null; grade: string | null }>(
    `SELECT n.id, n.title, n.title_en, n.url, n.summary, n.published_at, n.fetched_at, n.dated, n.language, n.source_id, s.name AS source, s.homepage, s.tier, s.category, s.grade, s.country, s.editorial_relevance
     FROM news_items n JOIN news_sources s ON s.id = n.source_id WHERE n.story_id = $1 ORDER BY s.tier, n.published_at`, [storyId])).rows;
}

/** Stage 4 over the open stories: store the pre-score; those below the threshold stay 'discovered' with a reason. */
export async function preScoreStories(db: Db, threshold: number) {
  const open = (await db.query<{ id: string }>(`SELECT id FROM news_stories WHERE status = 'discovered' AND first_seen_at > now() - interval '5 days'`)).rows;
  let above = 0;
  for (const s of open) {
    const items = await storyItems(db, s.id);
    const score = items.length ? preScore(items) : -99;
    const ok = score >= threshold;
    if (ok) above++;
    await db.query(`UPDATE news_stories SET score = $2, filter_reason = $3, updated_at = now() WHERE id = $1`, [s.id, score, ok ? null : `pre-score ${score} below ${threshold}`]);
  }
  return { stories: open.length, aboveThreshold: above };
}

// ------------------------------------------------------------------ regions
export const REGIONS: Record<string, string> = { europe: 'Europe', north_america: 'North America', latin_america: 'Latin America', asia_pacific: 'Asia-Pacific', middle_east: 'Middle East', africa: 'Africa', global: 'Global' };
const BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));
export function regionOf(code: string): string | null {
  if (code === 'EU') return 'europe';
  if (code === 'INT') return 'global';
  const c = BY_CODE.get(code === 'UK' ? 'GB' : code);
  if (!c) return null;
  if (c.region === 'Europe') return 'europe';
  if (c.region === 'Americas') return c.subregion === 'Northern America' ? 'north_america' : 'latin_america';
  if (c.region === 'Africa') return 'africa';
  if (c.region === 'Asia') return c.subregion === 'Western Asia' ? 'middle_east' : 'asia_pacific';
  if (c.region === 'Oceania') return 'asia_pacific';
  return 'global';
}
export const regionsOf = (codes: string[]) => [...new Set(codes.map(regionOf).filter(Boolean) as string[])];
