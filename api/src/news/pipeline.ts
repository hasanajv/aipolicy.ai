// AI Policy News — from collected items to stories an editor can publish.
//
//   1. cluster   group items that report the same event (title similarity within 4 days), one story per event
//   2. score     rank stories: independent sources weighted by credibility tier, an official or primary source,
//                recency, and how clearly the coverage is about governance
//   3. read      fetch the article text of the best items (robots.txt honoured, 30-day cache)
//   4. draft     the news-editor prompt decides publish/reject and writes headline, dek, why it matters, key facts
//   5. ground    every key fact must quote its source word for word; every number must appear in the sources
//   6. queue     the story waits on the News desk until an editor accepts, edits or rejects it. Nothing is public before.
import { z } from 'zod';
import type { Db } from '../db.js';
import type { Ai } from '../ai/llm.js';
import { loadPrompt } from '../ai/llm.js';
import { quoteIn, unknownNumbers } from '../ai/grounding.js';
import { politeGet, robotsAllowed, articleText, ogImage } from './web.js';
import type { Fetcher } from './ingest.js';

export const NEWS_TOPICS = ['safety', 'frontier_models', 'risk_management', 'transparency', 'data_protection', 'copyright', 'liability', 'non_discrimination', 'biometrics', 'generative_ai', 'elections', 'child_safety', 'labour', 'competition', 'consumer_protection', 'public_sector', 'defence', 'critical_infrastructure', 'research_compute', 'education', 'finance', 'health'] as const;
export const NEWS_KINDS = ['legislation', 'regulation', 'guidance', 'standard', 'enforcement', 'court', 'government', 'multilateral', 'industry', 'safety', 'research', 'incident'] as const;
const REJECT = ['not_ai', 'not_news', 'promotional', 'duplicate', 'insufficient_sourcing', 'no_text'] as const;

export const draftSchema = z.object({
  decision: z.enum(['publish', 'reject']),
  reject_reason: z.enum(REJECT).nullable(),
  headline: z.string().max(120),
  dek: z.string().max(400),
  why_it_matters: z.string().max(300),
  kind: z.enum(NEWS_KINDS).nullable(),
  jurisdictions: z.array(z.string().regex(/^([A-Z]{2}|EU|INT)$/)).max(8),
  topics: z.array(z.enum(NEWS_TOPICS)).max(6),
  significance: z.number().int().min(1).max(5),
  body: z.string().max(2200),
  image_brief: z.string().max(300),
  key_facts: z.array(z.object({ text: z.string().max(400), quote: z.string().max(400), source: z.number().int().min(0) })).max(20),
  primary_source: z.number().int().min(0).nullable(),
  update_of: z.string().nullable(),
});
export type Draft = z.infer<typeof draftSchema>;

// ------------------------------------------------------------------ 1. cluster
const STOP = new Set('the a an and or of to in on for with by from at as is are was were be been its it this that these those new says said will would could after over under into about amid than more most has have had not no its their his her ai artificial intelligence introducing introduces introduce welcome announcing announces launches launch blog post read min update updates week weekly newsletter episode podcast video nur auf englisch verfügbar'.split(' '));
export const tokens = (s: string) => new Set(s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N} ]+/gu, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)));
export function similarity(a: Set<string>, b: Set<string>) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  if (inter < Math.min(2, a.size, b.size)) return 0;  // one shared word is never enough to call it the same event
  return inter / Math.min(a.size, b.size);           // overlap coefficient: robust to headlines of different length
}
const SAME_EVENT = 0.6;

export async function clusterItems(db: Db) {
  // News is what happened in the last 4 days; older items read from listing pages are left out.
  const items = (await db.query<{ id: string; title: string; published_at: string; source_id: string }>(
    `SELECT id, title, published_at, source_id FROM news_items WHERE story_id IS NULL AND NOT hidden AND fetched_at > now() - interval '7 days'
       AND published_at > now() - interval '4 days' ORDER BY published_at`)).rows;
  if (!items.length) return { clustered: 0, newStories: 0 };
  const recent = (await db.query<{ story_id: string; title: string; source_id: string }>(
    `SELECT n.story_id, n.title, n.source_id FROM news_items n JOIN news_stories s ON s.id = n.story_id WHERE s.first_seen_at > now() - interval '4 days'`)).rows;
  const groups = new Map<string, Set<string>[]>();
  const sourcesOf = new Map<string, Set<string>>();
  const add = (id: string, t: Set<string>, src: string) => { const g = groups.get(id) ?? []; g.push(t); groups.set(id, g); const ss = sourcesOf.get(id) ?? new Set(); ss.add(src); sourcesOf.set(id, ss); };
  for (const r of recent) add(r.story_id, tokens(r.title), r.source_id);
  let newStories = 0;
  for (const it of items) {
    const t = tokens(it.title);
    let best: { id: string; sim: number } | null = null;
    for (const [id, titles] of groups) {
      const srcs = sourcesOf.get(id)!;
      if (srcs.size === 1 && srcs.has(it.source_id)) continue;   // a site's own posts are not one event
      const sim = Math.max(...titles.map((x) => similarity(t, x)));
      if (sim >= SAME_EVENT && (!best || sim > best.sim)) best = { id, sim };
    }
    let storyId = best?.id;
    if (!storyId) {
      storyId = (await db.query<{ id: string }>(`INSERT INTO news_stories (status) VALUES ('candidate') RETURNING id`)).rows[0]!.id;
      newStories++;
    }
    await db.query('UPDATE news_items SET story_id = $2 WHERE id = $1', [it.id, storyId]);
    add(storyId, t, it.source_id);
  }
  return { clustered: items.length, newStories };
}

// ------------------------------------------------------------------ 2. score
interface StoryItem { id: string; title: string; url: string; summary: string | null; published_at: string; topics: string[]; source: string; homepage: string; tier: number; category: string | null; kind: string; fetched_at?: string }
const OFFICIAL = new Set(['government', 'regulator', 'parliament', 'court', 'multilateral', 'standards']);

export function scoreStory(items: StoryItem[], now = Date.now()) {
  const bySource = new Map<string, StoryItem>();
  for (const i of items) if (!bySource.has(i.source)) bySource.set(i.source, i);
  let score = 0;
  for (const i of bySource.values()) score += i.tier === 1 ? 3 : i.tier === 2 ? 2 : 1;
  if ([...bySource.values()].some((i) => OFFICIAL.has(i.category ?? ''))) score += 2;
  if ([...bySource.values()].some((i) => i.category === 'company')) score += 1;
  const newest = Math.max(...items.map((i) => new Date(i.published_at).getTime()));
  const ageH = (now - newest) / 3_600_000;
  score += ageH < 24 ? 2 : ageH < 72 ? 1 : 0;
  // Policy relevance decides most: rules, enforcement, guidance, standards and rights first; product news and opinion last.
  const topics = new Set(items.flatMap((i) => i.topics));
  const policy = [...topics].filter((t) => ['legislation', 'enforcement', 'guidance', 'standards'].includes(t)).length;
  score += policy ? 3 + Math.min(3, policy) : topics.has('rights') ? 1 : -4;
  if ([...bySource.values()].some((i) => OFFICIAL.has(i.category ?? ''))) score += 2;   // official source: +4 in total
  // A page with no date of its own got the time we read it: likely a standing page (a policy overview), not news.
  const undated = (i: StoryItem) => !!i.fetched_at && Math.abs(new Date(i.fetched_at).getTime() - new Date(i.published_at).getTime()) < 120_000;
  if (items.every(undated)) score -= 5;
  return score;
}

async function itemsOf(db: Db, storyId: string) {
  return (await db.query<StoryItem>(`SELECT n.id, n.title, n.url, n.summary, n.published_at, n.fetched_at, n.topics, s.name AS source, s.homepage, s.tier, s.category, s.kind
    FROM news_items n JOIN news_sources s ON s.id = n.source_id WHERE n.story_id = $1 ORDER BY s.tier, n.published_at`, [storyId])).rows;
}

// ------------------------------------------------------------------ 3. read
export async function textOf(db: Db, item: { id: string; url: string }, fetcher: Fetcher): Promise<string> {
  const cached = (await db.query<{ text: string | null }>('SELECT text FROM news_item_texts WHERE item_id = $1', [item.id])).rows[0];
  if (cached) return cached.text ?? '';
  let text = '', status = 'ok', image: string | null = null;
  try {
    if (!(await robotsAllowed(item.url, fetcher))) status = 'robots';
    else {
      const { res, body, tooLarge } = await politeGet(item.url, fetcher, 'text/html,application/xhtml+xml');
      status = !res.ok ? `http_${res.status}` : tooLarge ? 'too_large' : 'ok';
      if (status === 'ok') { text = articleText(body); image = ogImage(body, item.url); if (!text) status = 'empty'; }
    }
  } catch { status = 'error'; }
  await db.query('INSERT INTO news_item_texts (item_id, text, status, image_url) VALUES ($1,$2,$3,$4) ON CONFLICT (item_id) DO NOTHING', [item.id, text || null, status, image]);
  return text;
}

// ------------------------------------------------------------------ 4–5. draft and ground
export function ground(d: Draft, sources: string[]) {
  const issues: string[] = [];
  const facts = d.key_facts.slice(0, 8).map((f) => ({ ...f, verified: quoteIn(f.quote, sources[f.source]) }));
  const unverified = facts.filter((f) => !f.verified);
  if (unverified.length) issues.push(`${unverified.length} key fact${unverified.length === 1 ? '' : 's'} could not be found word for word in the source and ${unverified.length === 1 ? 'was' : 'were'} removed`);
  const kept = facts.filter((f) => f.verified);
  if (d.decision === 'publish' && !kept.length) issues.push('No key fact could be verified against the sources');
  const nums = unknownNumbers([d.headline, d.dek, d.why_it_matters, d.body].join(' '), sources);
  if (nums.length) issues.push(`Numbers not found in any source: ${nums.join(', ')}`);
  if (d.headline.length > 90) issues.push('Headline longer than 90 characters');
  const words = d.body.split(/\s+/).filter(Boolean).length;
  if (d.decision === 'publish' && (words < 140 || words > 280)) issues.push(`Article is ${words} words; aim for about 200`);
  return { facts: kept, grounding: { ok: !issues.length, issues } };
}

export async function draftStory(db: Db, ai: Ai, storyId: string, fetcher: Fetcher) {
  const items = (await itemsOf(db, storyId)).slice(0, 5);
  if (!items.length) return null;
  const texts = await Promise.all(items.map(async (i) => {
    const body = await textOf(db, i, fetcher);
    return [i.title, i.summary ?? '', body].filter(Boolean).join('\n\n');
  }));
  const recent = (await db.query<{ id: string; headline: string }>(`SELECT id, headline FROM news_stories WHERE id <> $1 AND headline IS NOT NULL AND (status = 'published' AND published_at > now() - interval '14 days' OR status = 'proposed' AND drafted_at > now() - interval '7 days') ORDER BY coalesce(published_at, drafted_at) DESC LIMIT 80`, [storyId])).rows;
  const prompt = loadPrompt('news-editor');
  const r = await ai.json({
    task: 'news.draft', prompt, schema: draftSchema, maxTokens: 6000,
    input: {
      today: new Date().toISOString().slice(0, 10),
      items: items.map((i, k) => ({ index: k, publisher: i.source, tier: i.tier, category: i.category, url: i.url, date: new Date(i.published_at).toISOString().slice(0, 10), title: i.title, text: texts[k]!.slice(0, 9000) })),
      recent_headlines: recent.map((x, k) => ({ ref: `S${k + 1}`, headline: x.headline })),
    },
  });
  const d = r.data;
  const { facts, grounding } = ground(d, texts);
  const updateOf = d.update_of && /^S\d+$/.test(d.update_of) ? recent[Number(d.update_of.slice(1)) - 1]?.id ?? null : null;
  const primary = d.primary_source != null ? items[d.primary_source]?.id ?? items[0]!.id : items[0]!.id;
  const status = d.decision === 'publish' ? 'proposed' : 'rejected';
  await db.query(`UPDATE news_stories SET status = $2, headline = $3, dek = $4, why_it_matters = $5, kind = $6, jurisdictions = $7, topics = $8, significance = $9,
      key_facts = $10::jsonb, primary_item = $11, grounding = $12::jsonb, reject_reason = $13, rejected_by_ai = $14, update_of = $15, ai_provider = $16, ai_model = $17,
      prompt_version = $18, body = $19, drafted_at = now(), updated_at = now() WHERE id = $1`,
    [storyId, status, d.headline || null, d.dek || null, d.why_it_matters || null, d.kind, d.jurisdictions, d.topics, d.significance,
      JSON.stringify(facts.map((f) => ({ text: f.text, quote: f.quote, item: items[f.source]?.id, url: items[f.source]?.url, publisher: items[f.source]?.source }))),
      primary, JSON.stringify(grounding), d.reject_reason, status === 'rejected', updateOf, r.provider, r.model, r.promptVersion, d.body || null]);
  if (status === 'proposed') await pictureFor(db, ai, storyId, primary, d.image_brief || d.headline);
  return { status, grounding };
}

/** One pass of the desk pipeline. Called by the scheduler after each collection run. */
// ------------------------------------------------------------------ no repeats
/** A candidate repeats a story we already have (drafted or published in the last 7 days) when its headlines
 *  overlap strongly with that story's headlines or sources. Repeats are marked and never sent to the AI. */
export async function isRepeat(db: Db, storyId: string) {
  const mine = (await db.query<{ title: string; url: string }>('SELECT title, url FROM news_items WHERE story_id = $1', [storyId])).rows;
  if (!mine.length) return false;
  const others = (await db.query<{ id: string; headline: string | null; title: string; url: string }>(`SELECT s.id, s.headline, i.title, i.url FROM news_stories s JOIN news_items i ON i.story_id = s.id
    WHERE s.id <> $1 AND s.status IN ('proposed','published') AND coalesce(s.drafted_at, s.first_seen_at) > now() - interval '7 days'`, [storyId])).rows;
  const urls = new Set(others.map((o) => o.url));
  const hit = others.find((o) => mine.some((m) => urls.has(m.url) || similarity(tokens(m.title), tokens(o.title)) >= 0.6 || (o.headline && similarity(tokens(m.title), tokens(o.headline)) >= 0.6)));
  if (!hit) return false;
  await db.query(`UPDATE news_stories SET status = 'rejected', reject_reason = 'duplicate', rejected_by_ai = true, update_of = $2, drafted_at = now(), updated_at = now() WHERE id = $1`, [storyId, hit.id]);
  return true;
}

// ------------------------------------------------------------------ 6. pictures
const STYLE = 'Editorial illustration for a policy news article. Flat, calm, modern, muted palette of warm paper white, ink navy and brick red. ' +
  'Abstract and symbolic: no text, no letters, no logos, no flags, no real people or recognisable faces, no photorealism.';
export async function picturesAuto(db: Db) {
  return ((await db.query<{ value: { auto: boolean } }>(`SELECT value FROM settings WHERE key = 'news.pictures'`)).rows[0]?.value?.auto) ?? true;
}
/** Draws an AI illustration for a story and stores it; the picture is labelled as an illustration wherever it appears. */
export async function illustrate(db: Db, ai: Ai, storyId: string, brief: string) {
  if (!ai.image) throw new Error('no image provider');
  const img = await ai.image({ task: 'news.image', prompt: `${STYLE}\nSubject: ${brief.slice(0, 300)}` });
  await db.query(`INSERT INTO news_images (story_id, mime, data, prompt, model) VALUES ($1,$2,$3,$4,$5)
    ON CONFLICT (story_id) DO UPDATE SET mime = EXCLUDED.mime, data = EXCLUDED.data, prompt = EXCLUDED.prompt, model = EXCLUDED.model, created_at = now()`,
    [storyId, img.mime, img.data, brief, img.model]);
  const image = { kind: 'generated', url: `/v1/news/${storyId}/image`, credit: 'Illustration: AI-generated for aipolicy', alt: brief.slice(0, 200) };
  await db.query('UPDATE news_stories SET image = $2::jsonb, updated_at = now() WHERE id = $1', [storyId, JSON.stringify(image)]);
  return image;
}
/** The story's picture: the photo the source published with the article (the primary source's first); an AI illustration
 *  only when no source has one. The publisher is credited under the photo. */
export async function pictureFor(db: Db, ai: Ai, storyId: string, primaryItem: string, brief: string) {
  const cands = await imageCandidates(db, storyId);
  const pick = cands.find((c) => c.item === primaryItem) ?? cands[0];
  if (pick) {
    const image = { kind: 'source', url: pick.url, credit: `Photo: ${pick.publisher}`, page: pick.page, alt: brief.slice(0, 200) };
    await db.query('UPDATE news_stories SET image = $2::jsonb, updated_at = now() WHERE id = $1', [storyId, JSON.stringify(image)]);
    return image;
  }
  if ((await picturesAuto(db)) && ai.image) { try { return await illustrate(db, ai, storyId, brief); } catch { /* the editor can add one on the desk */ } }
  return null;
}

/** Preview images published by the story's own sources: the editor may use one where the publisher allows it. */
const GENERIC = /logo|favicon|placeholder|default|fallback|sprite|avatar|icon|\.svg(\?|$)/i;
export async function imageCandidates(db: Db, storyId: string) {
  const rows = (await db.query<{ url: string; publisher: string; page: string; item: string; reuse: number }>(`SELECT t.image_url AS url, x.name AS publisher, i.url AS page, i.id AS item,
      (SELECT count(*)::int FROM news_item_texts t2 JOIN news_items i2 ON i2.id = t2.item_id WHERE t2.image_url = t.image_url AND i2.source_id = i.source_id) AS reuse
    FROM news_items i JOIN news_sources x ON x.id = i.source_id JOIN news_item_texts t ON t.item_id = i.id WHERE i.story_id = $1 AND t.image_url IS NOT NULL ORDER BY x.tier`, [storyId])).rows;
  // A logo, a placeholder, or the same picture a site puts on many of its pages is not a photo of this story.
  return rows.filter((r) => !GENERIC.test(r.url) && r.reuse < 3).map(({ reuse: _, ...r }) => r);
}

/** The daily edition: editors publish 8 to 12 stories a day (changeable on the AI Policy News page). */
export async function editionTarget(db: Db): Promise<{ min: number; max: number }> {
  const v = (await db.query<{ value: { min: number; max: number } }>(`SELECT value FROM settings WHERE key = 'news.edition'`)).rows[0]?.value;
  return { min: v?.min ?? 5, max: v?.max ?? 5 };
}

/** How many more stories today: at most the daily maximum (5) of accepted-or-waiting drafts. AI rejections do not count. */
export async function draftsStillNeeded(db: Db) {
  const { max } = await editionTarget(db);
  const done = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM news_stories WHERE status IN ('proposed','published') AND drafted_at >= date_trunc('day', now())`)).rows[0]!.n;
  return Math.max(0, max - done);
}

export async function runNewsPipeline(db: Db, ai: Ai | null, fetcher: Fetcher = fetch, opts: { limit?: number; minScore?: number; proposals?: number } = {}) {
  const c = await clusterItems(db);
  const cands = (await db.query<{ id: string }>(`SELECT id FROM news_stories WHERE status = 'candidate' AND first_seen_at > now() - interval '5 days'`)).rows;
  for (const s of cands) {
    const items = await itemsOf(db, s.id);
    await db.query('UPDATE news_stories SET score = $2 WHERE id = $1', [s.id, items.length ? scoreStory(items) : 0]);
  }
  const out = { ...c, drafted: 0, proposed: 0, rejected: 0, failed: 0, skipped: 0 };
  if (!ai) return { ...out, skipped: cands.length };
  const queue = (await db.query<{ id: string }>(`SELECT id FROM news_stories WHERE status = 'candidate' AND score >= $1 AND first_seen_at > now() - interval '5 days'
    ORDER BY score DESC, first_seen_at DESC LIMIT $2`, [opts.minScore ?? 3, opts.limit ?? 15])).rows;
  for (const s of queue) {
    if (opts.proposals !== undefined && out.proposed >= opts.proposals) break;   // today's stories are in
    if (await isRepeat(db, s.id)) { out.skipped++; continue; }
    try {
      const r = await draftStory(db, ai, s.id, fetcher);
      if (!r) continue;
      out.drafted++;
      if (r.status === 'proposed') out.proposed++; else out.rejected++;
    } catch { out.failed++; }
  }
  return out;
}
