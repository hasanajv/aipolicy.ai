// AI Policy News — the daily "Top 5 in AI" digest, WITHOUT AI (owner, 1 Dec 2026: "the news needs to be crawled as they
// previously were, with 5 top global ai news per day. as planned before."). docs/NEWS-DIGEST.md; migration 340.
//
// While AI is off, the daily window cannot write articles. The crawler, the rules and the clustering keep running without
// AI (the frequent `news` job); once a day, in the daily window (window.ts), this module picks the day's five most
// important AI stories from those clustered stories, by the WRITTEN rule below, and lists each with:
//   the publisher's own headline · the publisher's own short description from the feed (only when the feed gives one;
//   never written by aipolicy, never by AI) · source · date · link to the original · "also reported by N sources".
// Nothing is public until an editor approves the day ("Approve today's five", per-item reject with a reason), unless a
// Super Administrator has switched auto-publish on (off by default).
//
// Each item keeps its news_stories id, so the same five can become full articles once AI is switched on.
//
// THE RULE (DIGEST_RULE_VERSION). A candidate is a clustered story (open: discovered or assessed; it passed the existing
// rule filters and the pre-score of stages.ts) with at least one report in the last 36 hours. Stories below the pre-score
// are read too, but only to count further sources of the same event (they are never picked on their own). Points:
//   independent sources   4 per distinct source that is not the company announcing (category "company"), at most 5 counted;
//                         aipolicy's own Intelligence Hub entries are not candidates (the digest lists other publishers)
//   authority             best source tier: tier 1 = 6, tier 2 = 4, other = 2; +3 when an official body (government,
//                         regulator, parliament, court, multilateral, standards) is among the sources
//   relevance             governance signal (law, regulator, court, treaty, … in any of the languages of stages.ts) +6;
//                         policy topics of classify.ts (legislation, enforcement, guidance, standards, rights) +2 each, at most +6;
//                         other subject signals (research, society, investment) +1 each, at most +3
//                         an AI term (classify.ts) in a headline itself, not only in a description: +4
//   recency               newest report under 12 h +4, under 24 h +2, under 36 h 0
// Before scoring, stories the crawler's clustering kept apart are merged when they report the same event without AI
// (sameEvent, top5-v2): a shared address; a shared name and two shared key terms within 48 hours, one of them in both
// headlines; headlines overlapping ≥ 0.6; or headline key terms with a Jaccard index ≥ 0.35 (at least three shared).
// A merged story counts all its sources.
//
// The AI-policy gate (top5-v2, lead decision of 1 Dec 2026): AI-policy and governance stories (policyRelevant) fill the
// five first; a general AI story only fills a slot that is left, and is marked filler ("general AI (filler)" in admin).
// A candidate is set aside (with the reason counted) when: no independent source; not about AI (no AI term of
// classify.ts in any headline or description); a routine administrative notice (information collections, meeting
// notices, systems of records) or a protocol release (a minister attends, visits, congratulates); older than 36 h; fewer than MIN_SCORE points; it repeats a
// story listed in an earlier digest or published, in review or rejected in the newsroom in the last 60 days (same address
// or headlines overlapping ≥ 0.6, the rule of stages.ts); or it is the same event as a story already picked today.
// Order: points, then independent sources, then the newest report, then the story id. At most five; fewer when fewer
// qualify, and the reason is recorded. No AI is called anywhere in this module.
import type { Db } from '../db.js';
import { tokens, similarity, OFFICIAL, SIGNAL } from './stages.js';
import { isAiRelated, classify } from './classify.js';
import { decodeEntities } from '../core/html.js';

/** Feed text as the publisher wrote it: character references decoded (&#039; → ’ etc.), whitespace collapsed. */
export const plain = (s: string) => decodeEntities(String(s)).replace(/\s+/g, ' ').trim();

export const DIGEST_RULE_VERSION = 'top5-v2 (1 Dec 2026)';
export const DIGEST_MAX = 5;
export const MIN_SCORE = 12;
export const MAX_AGE_HOURS = 36;
export const LOOKBACK_DAYS = 60;
const SAME = 0.6;

export interface CandItem { title: string; url: string; summary: string | null; published_at: string | Date; source_id: string; source: string; tier: number; category: string | null; language: string | null; ai_only: boolean }
/** `weak`: the story did not pass the crawler's pre-score on its own; it can support a story that did (more sources), never be picked alone. */
export interface Candidate { id: string; items: CandItem[]; weak?: boolean }
export interface Prior { heads: Set<string>[]; urls: Set<string> }
export type SkipReason = 'below_prescore' | 'no_independent_source' | 'not_ai' | 'routine_notice' | 'too_old' | 'below_minimum' | 'repeat' | 'same_event';
export const SKIP_TEXT: Record<SkipReason, string> = {
  below_prescore: 'below the crawler’s pre-score',
  no_independent_source: 'only the announcing company reported it',
  not_ai: 'not about AI',
  routine_notice: 'a routine administrative notice or protocol release',
  too_old: 'older than 36 hours',
  below_minimum: `fewer than ${MIN_SCORE} points`,
  repeat: 'repeats a story listed, published or rejected in the last 60 days',
  same_event: 'same event as a story already picked',
};
/** `policy`: the story passes the AI-policy and governance gate (policyRelevant); otherwise it may only fill a slot. */
export interface Scored { cand: Candidate; score: number; detail: Record<string, number>; independent: number; newest: number; policy: boolean; filler?: boolean }

/** Routine administrative notices of official gazettes: paperwork, not news. */
export const ROUTINE = /^(agency information collection activities|information collection|sunshine act meeting|privacy act of 1974|notice of (public )?meeting|meeting notice|submission for omb review|proposed collection|agenda:)/i;
/** Protocol press releases (a minister attends, visits, greets): not news of a decision. */
export const PROTOCOL = /\b(attends|attended|pays (a )?(courtesy )?visit|courtesy call|delivers (opening |keynote )?(remarks|speech|address)|congratulat\w*|greetings|condolences)\b/i;
/** Words that make a headline about AI policy and governance (with the governance signal of stages.ts and the policy
 *  topics of classify.ts): public actors and the subject matter of rules. */
export const POLICY_TERMS = /\b(policy|policies|rules?|laws|legislation|bills|government|governments|minister|ministry|lawmakers?|legislators?|regulat\w*|senate|parliament|congress|commission|court|judge|envoy|officials?|agency|white house|treaty|summit|sanctions?|export controls?|antitrust|privacy|copyright|lawsuit|sued|sues|ban|bans|banned|election|elections|governance)\b/gi;
const POLICY_HEAD = [...SIGNAL.slice(0, 3).map(([re]) => re), POLICY_TERMS];
const distinctHits = (text: string) => { const w = new Set<string>(); for (const m of text.matchAll(new RegExp(POLICY_TERMS.source, 'gi'))) w.add(m[0].toLowerCase()); for (const [re] of SIGNAL.slice(0, 3)) for (const m of text.matchAll(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'))) w.add(m[0].toLowerCase()); return w.size; };
/**
 * The AI-policy gate (top5-v2, lead decision of 1 Dec 2026: aipolicy is an AI-policy platform). A story is about AI policy
 * or governance when a headline names a rule, a public actor or a governance subject (governance signal of stages.ts,
 * policy topics of classify.ts or POLICY_TERMS), when its descriptions name at least two different such terms, or when an
 * official body (government, regulator, parliament, court, multilateral, standards) is among its sources.
 */
export function policyRelevant(c: Candidate) {
  if (c.items.some((i) => OFFICIAL.has(i.category ?? '') && i.category !== 'hub')) return true;
  if (c.items.some((i) => POLICY_HEAD.some((re) => new RegExp(re.source, re.flags.replace('g', '')).test(i.title)) || classify(i.title).topics.some((t) => POLICY_TOPICS.includes(t)))) return true;
  return c.items.some((i) => distinctHits(String(i.summary ?? '').slice(0, 600)) >= 2);
}
const POLICY_TOPICS = ['legislation', 'enforcement', 'guidance', 'standards', 'rights'];
const ms = (d: string | Date) => new Date(d).getTime();

/** Points of one candidate under the rule, or the reason it is not eligible. Pure. */
export function scoreCandidate(c: Candidate, now = Date.now()): Scored | { skip: SkipReason } {
  const bySource = new Map<string, CandItem>();
  for (const i of c.items) if (!bySource.has(i.source_id)) bySource.set(i.source_id, i);
  const srcs = [...bySource.values()];
  const independent = srcs.filter((i) => i.category !== 'company').length;
  if (!independent) return { skip: 'no_independent_source' };
  const text = c.items.map((i) => `${i.title} ${i.summary ?? ''}`).join(' ');
  if (c.items.every((i) => ROUTINE.test(i.title) || PROTOCOL.test(i.title))) return { skip: 'routine_notice' };
  if (!isAiRelated(text)) return { skip: 'not_ai' };
  const newest = Math.max(...c.items.map((i) => ms(i.published_at)));
  const ageH = (now - newest) / 3.6e6;
  if (ageH >= MAX_AGE_HOURS) return { skip: 'too_old' };
  const tier = Math.min(...srcs.map((i) => i.tier ?? 3));
  const topics = classify(text).topics.filter((t) => POLICY_TOPICS.includes(t)).length;
  const others = SIGNAL.slice(3).filter(([re]) => re.test(text)).length;
  const detail = {
    sources: 4 * Math.min(5, independent),
    authority: (tier === 1 ? 6 : tier === 2 ? 4 : 2) + (srcs.some((i) => OFFICIAL.has(i.category ?? '') && i.category !== 'hub') ? 3 : 0),
    governance: SIGNAL.slice(0, 3).some(([re]) => re.test(text)) ? 6 : 0,
    topics: Math.min(6, 2 * topics),
    subjects: Math.min(3, others),
    headline: c.items.some((i) => isAiRelated(i.title)) ? 4 : 0,
    recency: ageH < 12 ? 4 : ageH < 24 ? 2 : 0,
  };
  const score = Object.values(detail).reduce((a, b) => a + b, 0);
  if (score < MIN_SCORE) return { skip: 'below_minimum' };
  return { cand: c, score, detail, independent, newest, policy: policyRelevant(c) };
}

const headsOf = (c: Candidate) => c.items.map((i) => tokens(i.title));
const shared = (a: Set<string>, b: Set<string>) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n; };
/** Two candidates report the same event (no AI, top5-v2): a shared address; a shared name and two shared key terms
 *  within 48 hours (sameByEntities); headlines overlapping ≥ 0.6; or headline key terms with a Jaccard index ≥ 0.35
 *  (at least three shared). */
export function sameEvent(a: Candidate, b: Candidate) {
  if (a.items.some((i) => b.items.some((j) => i.url === j.url))) return true;
  if (sameByEntities(a, b)) return true;
  // Headlines: the crawler's own rule (overlap ≥ 0.6, stages.ts), or a Jaccard index ≥ 0.35 over the headlines' key
  // terms (stop words removed, crudely stemmed) with at least three shared. Descriptions alone never merge (feeds repeat
  // boilerplate). Measured on the crawl of 1 Dec 2026: the looser top5-v1 headline rules (overlap ≥ 0.4; two shared
  // headline words and 30 % of all words) made 15 false merges in 25; see docs/NEWS-DIGEST.md.
  const ha = headsOf(a), hb = headsOf(b);
  if (ha.some((x) => hb.some((y) => similarity(x, y) >= SAME))) return true;
  const ta = a.items.map((i) => termsOf(i.title)), tb = b.items.map((i) => termsOf(i.title));
  return ta.some((x) => tb.some((y) => { const n = shared(x, y); return n >= 3 && n / (x.size + y.size - n) >= 0.35; }));
}
// ---- top5-v2: named entities and key terms (no AI). Reports of one event name the same organisation, person or
// product and the same subject, in words that differ ("finds ways to attack encryption" / "method to break encryption").
/** Capitalised words that are not names (sentence openers, frequent words) and names too common to identify an event. */
const NOT_NAMES = new Set('the a an and or but of in on at to for from with by as is are was were be its it this that these those how why what when where who which here there new after before over under about amid into than more most says said will would could can may also just not no yes our your their his her we you they i ai artificial intelligence us u.s eu uk europe european china chinese america american report reports opinion analysis exclusive watch live update breaking today monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december'.split(' '));
/** Names in a text: capitalised words (and acronyms) that are not on NOT_NAMES, possessive removed, lower-cased. */
export function namesOf(text: string) {
  const out = new Set<string>();
  for (const m of String(text).matchAll(/(?<![\p{L}\p{N}])(\p{Lu}[\p{L}\p{N}&.-]*\p{L}|\p{Lu}{2,})(?:[’']s)?(?![\p{L}\p{N}])/gu)) {
    const w = m[1]!.replace(/[’']s$/, '').toLowerCase().replace(/\.$/, '');
    if (w.length >= 3 && !NOT_NAMES.has(w)) out.add(w);
  }
  return out;
}
/** Key terms: words of five letters or more that are not stop words, crudely stemmed (theoretical ≈ theoretically). */
const stem = (w: string) => w.replace(/(ically|ally|ical|ly|ings|ing|ers|er|ed|es|s)$/, '');
export function termsOf(text: string) { const out = new Set<string>(); for (const w of tokens(text)) if (w.length >= 5) out.add(stem(w)); return out; }
const H48 = 48 * 3.6e6;
/** A Title Case Headline: most words of four letters or more start with a capital. */
export const titleCase = (t: string) => { const w = String(t).split(/\s+/).filter((x) => x.replace(/[^\p{L}]/gu, '').length >= 4); return w.length >= 3 && w.filter((x) => /^\p{Lu}/u.test(x)).length / w.length >= 0.6; };
/** Same event by names and terms, within 48 hours: at least one shared name, and at least two shared key terms, one of
 *  them in both headlines (headline + description words; names never count as terms). Names are read from sentence-case
 *  headlines and from descriptions, never from Title Case Headlines. */
export function sameByEntities(a: Candidate, b: Candidate) {
  const t = (c: Candidate) => Math.max(...c.items.map((i) => ms(i.published_at)));
  if (Math.abs(t(a) - t(b)) > H48) return false;
  const text = (c: Candidate, withSummary: boolean) => c.items.map((i) => `${i.title}. ${withSummary ? String(i.summary ?? '').slice(0, 400) : ''}`).join(' ');
  // Names come from headlines in sentence case and from descriptions; a Title Case Headline capitalises every word, so its
  // capitals say nothing about names.
  const nameText = (c: Candidate) => c.items.map((i) => `${titleCase(i.title) ? '' : i.title}. ${String(i.summary ?? '').slice(0, 400)}`).join(' ');
  const na = namesOf(nameText(a)), nb = namesOf(nameText(b));
  if (![...na].some((n) => nb.has(n))) return false;
  const names = new Set([...na, ...nb].map(stem));
  const ka = new Set([...termsOf(text(a, true))].filter((x) => !names.has(x))), kb = new Set([...termsOf(text(b, true))].filter((x) => !names.has(x)));
  const both = [...ka].filter((x) => kb.has(x));
  if (both.length < 2) return false;
  const ha = termsOf(text(a, false)), hb = termsOf(text(b, false));
  return both.some((x) => ha.has(x) && hb.has(x));
}

/** Merge candidates the crawler's clustering kept apart that report the same event; the first story id is kept. Pure. */
export function mergeSameEvent(cands: Candidate[]): Candidate[] {
  // Pairwise over the original stories, then connected groups (A≈B and B≈C put A, B and C together), so the result does
  // not depend on the order in which stories are read.
  const list = [...cands].sort((a, b) => (a.id < b.id ? -1 : 1));
  const root = list.map((_, i) => i);
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i]!)));
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (find(i) !== find(j) && sameEvent(list[i]!, list[j]!)) root[find(j)] = find(i);
  const groups = new Map<number, Candidate>();
  list.forEach((c, i) => {
    const g = groups.get(find(i));
    if (!g) { groups.set(find(i), { id: c.id, items: [...c.items], weak: !!c.weak }); return; }
    g.items.push(...c.items);
    if (g.weak && !c.weak) { g.id = c.id; g.weak = false; }   // the story id kept is one that passed the pre-score
  });
  return [...groups.values()];
}
const sameAs = (c: Candidate, p: Prior) => c.items.some((i) => p.urls.has(i.url)) || headsOf(c).some((m) => p.heads.some((h) => similarity(m, h) >= SAME));

/** The selection: at most `max` stories by the rule, with the count of every reason a candidate was set aside. Pure. */
export function selectDigest(cands: Candidate[], prior: Prior, opts: { now?: number; max?: number } = {}) {
  const now = opts.now ?? Date.now();
  const max = Math.max(0, Math.min(DIGEST_MAX, opts.max ?? DIGEST_MAX));
  const skipped: Partial<Record<SkipReason, number>> = {};
  const skip = (r: SkipReason) => { skipped[r] = (skipped[r] ?? 0) + 1; };
  const scored: Scored[] = [];
  for (const c of mergeSameEvent(cands)) {
    if (!c.items.length) continue;
    if (sameAs(c, prior)) { skip('repeat'); continue; }
    if (c.weak) { skip('below_prescore'); continue; }
    const s = scoreCandidate(c, now);
    if ('skip' in s) skip(s.skip); else scored.push(s);
  }
  scored.sort((a, b) => b.score - a.score || b.independent - a.independent || b.newest - a.newest || (a.cand.id < b.cand.id ? -1 : a.cand.id > b.cand.id ? 1 : 0));
  const picked: Scored[] = [];
  const taken: Prior = { heads: [], urls: new Set() };
  // top5-v2: AI-policy and governance stories fill the five first, in rule order; a general AI story is used only to
  // fill the slots left (marked filler, shown as "general AI (filler)" in the admin).
  for (const pass of [true, false]) {
    for (const s of scored) {
      if (picked.length >= max) break;
      if (s.policy !== pass || picked.includes(s)) continue;
      if (sameAs(s.cand, taken) || picked.some((p) => sameEvent(p.cand, s.cand))) { if (pass === s.policy) skip('same_event'); continue; }
      picked.push(pass ? s : { ...s, filler: true });
      for (const i of s.cand.items) { taken.urls.add(i.url); taken.heads.push(tokens(i.title)); }
    }
  }
  const fillers = picked.filter((p) => p.filler).length;
  const shortfall = picked.length >= max ? (fillers ? `${max - fillers} of ${max} about AI policy; ${fillers} general AI ${fillers === 1 ? 'story' : 'stories'} filled the rest.` : null)
    : `${picked.length} of ${max}: ${cands.length ? 'not enough stories met the selection rule' : 'no candidate stories were collected'}${Object.keys(skipped).length ? ` (set aside: ${Object.entries(skipped).map(([k, n]) => `${n} ${SKIP_TEXT[k as SkipReason]}`).join('; ')})` : ''}.`;
  return { picked, skipped, shortfall, eligible: scored.length, fillers };
}

/** The publisher's own short description, cleaned of markup and cut at a word boundary; null when the feed gave none. */
export function feedDescription(summary: string | null | undefined, title: string, max = 320): string | null {
  // Feed boilerplate (newsletter plugs, "continue reading") is not the publisher's description of the story: removed.
  const clean = plain(String(summary ?? '').slice(0, 4000).replace(/<[^>]*>/g, ' '));
  const PLUG = /^(this (story|article) (originally )?appeared in\b|.*\b(sign up|subscribe)\b.*(newsletter|inbox|here)|continue reading|read more\b|the post .{0,300} appeared first on)/i;
  const sentences = clean.split(/(?<=[.!?])\s+/);
  const plug = (x: string) => x.length < 400 && PLUG.test(x);
  while (sentences.length && plug(sentences[0]!)) sentences.shift();
  while (sentences.length && plug(sentences[sentences.length - 1]!)) sentences.pop();
  const s = sentences.join(' ').trim();
  if (s.length < 30) return null;
  if (similarity(tokens(s), tokens(title)) >= 0.9 && s.length < title.length + 20) return null;   // the headline repeated
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 40)).replace(/[\s,;:.–-]+$/, '')}…`;
}

/** The item a digest entry is shown from: English first, with a description, then the best tier, then the first report. */
export function leadItem(items: CandItem[]) {
  const has = new Map(items.map((i) => [i, !!feedDescription(i.summary, i.title)]));
  return [...items].sort((a, b) => Number(b.language === 'en') - Number(a.language === 'en') || Number(has.get(b)) - Number(has.get(a))
    || (a.tier ?? 3) - (b.tier ?? 3) || ms(a.published_at) - ms(b.published_at))[0]!;
}

// ------------------------------------------------------------------ settings
export async function digestSettings(db: Db): Promise<{ autoPublish: boolean }> {
  const v = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'news.digest'`)).rows[0]?.value;
  return { autoPublish: v?.autoPublish === true };
}
export async function setDigestSettings(db: Db, autoPublish: boolean, by: string) {
  await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ('news.digest', $1::jsonb, $2, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [JSON.stringify({ autoPublish }), by]);
  return { autoPublish };
}

// ------------------------------------------------------------------ data
const dayOf = (d: Date) => d.toISOString().slice(0, 10);

export async function loadCandidates(db: Db, now: Date): Promise<Candidate[]> {
  const rows = (await db.query<any>(`SELECT s.id AS story_id, s.filter_reason IS NOT NULL AS weak, i.title, i.url, i.summary, i.published_at, i.language, i.source_id, x.name AS source, x.tier, x.category, x.ai_only
    FROM news_stories s JOIN news_items i ON i.story_id = s.id JOIN news_sources x ON x.id = i.source_id
    WHERE s.status IN ('discovered','assessed') AND (s.filter_reason IS NULL OR s.filter_reason LIKE 'pre-score%') AND s.first_seen_at > $1::timestamptz - interval '4 days'
      AND i.filtered IS NULL AND NOT i.hidden AND i.source_id NOT IN ('aipolicy-intelligence-hub','aipolicy-datasets') AND i.published_at <= $1::timestamptz + interval '1 hour'
      AND EXISTS (SELECT 1 FROM news_items j WHERE j.story_id = s.id AND j.filtered IS NULL AND j.published_at > $1::timestamptz - make_interval(hours => $2))
    ORDER BY s.id, x.tier, i.published_at`, [now.toISOString(), MAX_AGE_HOURS])).rows;
  const by = new Map<string, Candidate>();
  for (const r of rows) {
    const c: Candidate = by.get(r.story_id) ?? { id: r.story_id, items: [], weak: !!r.weak };
    c.items.push({ title: r.title, url: r.url, summary: r.summary, published_at: r.published_at, source_id: r.source_id, source: r.source, tier: r.tier ?? 3, category: r.category, language: r.language, ai_only: !!r.ai_only });
    by.set(r.story_id, c);
  }
  return [...by.values()];
}

/** What the digest must not repeat: earlier digests' items (any decision) and the newsroom's handled stories, last 60 days. */
export async function loadPrior(db: Db, day: string, lookbackDays = LOOKBACK_DAYS): Promise<Prior> {
  const heads: Set<string>[] = [];
  const urls = new Set<string>();
  const d = (await db.query<{ headline: string; url: string; also: { url: string }[]; story_id: string | null }>(`SELECT headline, url, also, story_id FROM news_digest_items
    WHERE day < $1::date AND day >= $1::date - make_interval(days => $2)`, [day, lookbackDays])).rows;
  for (const r of d) { heads.push(tokens(r.headline)); urls.add(r.url); for (const a of r.also ?? []) if (a?.url) urls.add(a.url); }
  const storyIds = d.map((r) => r.story_id).filter(Boolean);
  const s = (await db.query<{ headline: string | null; en: string | null; title: string | null; url: string | null }>(`SELECT s.headline, s.assessment->>'headline_en' AS en, i.title, i.url
    FROM news_stories s LEFT JOIN news_items i ON i.story_id = s.id
    WHERE (s.status IN ('published','scheduled','approved','awaiting_verification','generated','rejected') AND coalesce(s.published_at, s.updated_at) > now() - make_interval(days => $1))
       OR s.id = ANY($2::uuid[])`, [lookbackDays, storyIds])).rows;
  for (const r of s) { for (const t of [r.headline, r.en, r.title]) if (t) heads.push(tokens(t)); if (r.url) urls.add(r.url); }
  return { heads, urls };
}

export interface DigestRow { day: string; status: string; rule_version: string; built_at: string; built_by: string; candidates: number; sources: number; shortfall: string | null; skipped: Record<string, number>; published_at: string | null; published_by: string | null }
const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
const digestOut = (r: any): DigestRow => ({ ...r, day: typeof r.day === 'string' ? r.day.slice(0, 10) : iso(r.day)!.slice(0, 10), built_at: iso(r.built_at)!, published_at: iso(r.published_at) });
const itemOut = (r: any) => ({ ...r, day: typeof r.day === 'string' ? r.day.slice(0, 10) : iso(r.day)!.slice(0, 10), published_at: iso(r.published_at), reviewed_at: iso(r.reviewed_at), score: Number(r.score) });

/**
 * Build the day's digest once (primary key on the day). Called in the daily window (window.ts), whether AI is on or off,
 * and by an administrator from the Daily runs page. Never calls AI. Publishes only when auto-publish is on.
 */
export async function buildDailyDigest(db: Db, opts: { now?: Date; by?: string } = {}) {
  const now = opts.now ?? new Date();
  const day = dayOf(now);
  const existing = (await db.query<any>(`SELECT * FROM news_digests WHERE day = $1`, [day])).rows[0];
  if (existing) return { status: 'exists' as const, digest: digestOut(existing) };
  const cands = await loadCandidates(db, now);
  const prior = await loadPrior(db, day);
  const sel = selectDigest(cands, prior, { now: now.getTime() });
  const sources = new Set(cands.flatMap((c) => c.items.map((i) => i.source_id))).size;
  const claimed = (await db.query<any>(`INSERT INTO news_digests (day, status, rule_version, built_at, built_by, candidates, sources, shortfall, skipped)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb) ON CONFLICT (day) DO NOTHING RETURNING *`,
    [day, sel.picked.length ? 'pending' : 'empty', DIGEST_RULE_VERSION, now.toISOString(), opts.by ?? 'scheduler', cands.filter((c) => !c.weak).length, sources, sel.shortfall, JSON.stringify(sel.skipped)])).rows[0];
  if (!claimed) return { status: 'exists' as const, digest: digestOut((await db.query<any>(`SELECT * FROM news_digests WHERE day = $1`, [day])).rows[0]) };
  for (const [k, p] of sel.picked.entries()) {
    const lead = leadItem(p.cand.items);
    const seen = new Set([lead.source_id]);
    const also: { name: string; url: string }[] = [];
    for (const i of p.cand.items) if (!seen.has(i.source_id)) { seen.add(i.source_id); also.push({ name: i.source, url: i.url }); }
    await db.query(`INSERT INTO news_digest_items (day, rank, story_id, headline, description, language, source_id, source_name, url, published_at, also, score, score_detail)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13::jsonb)`,
      [day, k + 1, p.cand.id, plain(lead.title).slice(0, 500), feedDescription(lead.summary, lead.title), lead.language, lead.source_id, lead.source, lead.url, new Date(lead.published_at).toISOString(),
        JSON.stringify(also.slice(0, 12)), p.score, JSON.stringify({ ...p.detail, independentSources: p.independent, policy: p.policy, filler: !!p.filler })]);
  }
  if (sel.picked.length && (await digestSettings(db)).autoPublish) await approveDigest(db, day, 'auto-publish', []);
  return { status: 'built' as const, digest: digestOut((await db.query<any>(`SELECT * FROM news_digests WHERE day = $1`, [day])).rows[0]), picked: sel.picked.length, skipped: sel.skipped };
}

export async function digestFor(db: Db, day: string) {
  const d = (await db.query<any>(`SELECT * FROM news_digests WHERE day = $1`, [day])).rows[0];
  if (!d) return null;
  const items = (await db.query<any>(`SELECT * FROM news_digest_items WHERE day = $1 ORDER BY rank`, [day])).rows.map(itemOut);
  return { ...digestOut(d), items };
}
export async function recentDigests(db: Db, limit = 30) {
  return (await db.query<any>(`SELECT d.*, (SELECT count(*)::int FROM news_digest_items i WHERE i.day = d.day) AS items,
      (SELECT count(*)::int FROM news_digest_items i WHERE i.day = d.day AND i.status = 'approved') AS approved FROM news_digests d ORDER BY day DESC LIMIT $1`, [limit])).rows
    .map((r) => ({ ...digestOut(r), items: r.items, approved: r.approved }));
}

export class DigestError extends Error { constructor(public code: string, message: string) { super(message); } }

/** "Approve today's five": the items named in `rejects` are rejected with their reason; every other pending item is
 *  approved and the day is published. With nothing left to approve the day stays unpublished. */
export async function approveDigest(db: Db, day: string, by: string, rejects: { id: string; reason: string }[]) {
  const d = (await db.query<any>(`SELECT status FROM news_digests WHERE day = $1`, [day])).rows[0];
  if (!d) throw new DigestError('not_found', 'No digest for this day.');
  for (const r of rejects) if (!r.reason?.trim()) throw new DigestError('reason_required', 'A rejected item needs a reason.');
  for (const r of rejects) await rejectDigestItem(db, r.id, r.reason, by, day);
  const ok = (await db.query(`UPDATE news_digest_items SET status = 'approved', reviewed_by = $2, reviewed_at = now() WHERE day = $1 AND status = 'pending' RETURNING id`, [day, by])).rows.length;
  const approved = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM news_digest_items WHERE day = $1 AND status = 'approved'`, [day])).rows[0]!.n;
  if (approved) await db.query(`UPDATE news_digests SET status = 'published', published_at = coalesce(published_at, now()), published_by = coalesce(published_by, $2) WHERE day = $1`, [day, by]);
  return { approvedNow: ok, approved, published: approved > 0 };
}

/** Reject one item (before or after publication: a published item is then withdrawn from the public page). */
export async function rejectDigestItem(db: Db, id: string, reason: string, by: string, day?: string) {
  if (!reason?.trim()) throw new DigestError('reason_required', 'A rejected item needs a reason.');
  const r = (await db.query<{ day: string }>(`UPDATE news_digest_items SET status = 'rejected', reject_reason = $2, reviewed_by = $3, reviewed_at = now()
    WHERE id = $1 ${day ? 'AND day = $4' : ''} RETURNING day`, day ? [id, reason.trim().slice(0, 500), by, day] : [id, reason.trim().slice(0, 500), by])).rows[0];
  if (!r) throw new DigestError('not_found', 'No such digest item.');
  const left = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM news_digest_items WHERE day = $1 AND status = 'approved'`, [r.day])).rows[0]!.n;
  if (!left) await db.query(`UPDATE news_digests SET status = CASE WHEN status = 'published' THEN 'pending' ELSE status END WHERE day = $1`, [r.day]);
  return { ok: true };
}

// ------------------------------------------------------------------ public shapes (published days, approved items only)
const publicItem = (r: any) => ({ rank: r.rank, headline: r.headline, description: r.description, language: r.language, source: r.source_name, url: r.url,
  publishedAt: iso(r.published_at), also: r.also ?? [], alsoCount: (r.also ?? []).length });

export async function publicDigest(db: Db, day?: string | null) {
  const d = (await db.query<any>(`SELECT * FROM news_digests WHERE status = 'published' ${day ? 'AND day = $1' : ''} ORDER BY day DESC LIMIT 1`, day ? [day] : [])).rows[0];
  if (!d) return null;
  const items = (await db.query<any>(`SELECT * FROM news_digest_items WHERE day = $1 AND status = 'approved' ORDER BY rank`, [d.day])).rows;
  const o = digestOut(d);
  return { day: o.day, sources: o.sources, ruleVersion: o.rule_version, publishedAt: o.published_at, items: items.map(publicItem) };
}
export async function publicDigestDays(db: Db, limit = 120) {
  return (await db.query<any>(`SELECT d.day, d.sources, (SELECT count(*)::int FROM news_digest_items i WHERE i.day = d.day AND i.status = 'approved') AS items,
      (SELECT headline FROM news_digest_items i WHERE i.day = d.day AND i.status = 'approved' ORDER BY rank LIMIT 1) AS lead
    FROM news_digests d WHERE d.status = 'published' ORDER BY d.day DESC LIMIT $1`, [limit])).rows
    .filter((r) => r.items > 0).map((r) => ({ day: digestOut(r).day, sources: r.sources, items: r.items, lead: r.lead }));
}

/** The review preview (never production): the day's digest with its PENDING items, in the public shape, labelled. */
export async function previewDigest(db: Db, day?: string | null) {
  const d = (await db.query<any>(`SELECT * FROM news_digests ${day ? 'WHERE day = $1' : ''} ORDER BY day DESC LIMIT 1`, day ? [day] : [])).rows[0];
  if (!d) return null;
  const items = (await db.query<any>(`SELECT * FROM news_digest_items WHERE day = $1 AND status <> 'rejected' ORDER BY rank`, [d.day])).rows;
  const o = digestOut(d);
  return { mode: 'review_preview', day: o.day, sources: o.sources, ruleVersion: o.rule_version, status: o.status, shortfall: o.shortfall, items: items.map(publicItem) };
}
