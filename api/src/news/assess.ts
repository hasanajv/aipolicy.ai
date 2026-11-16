// AI Policy News, stages 5–6: AI editorial assessment and editorial selection.
//
//   assess   an economical model scores a batch of stories in one call (headlines and short excerpts only, never full
//            articles) on seven dimensions, plus a separate factual confidence. The result is cached on the story and
//            reassessed only if the cluster grows. Weights are applied in code, so changing them needs no new AI call.
//   select   the day's target (default 5) is filled from the best-scoring stories above the minimum score, with
//            diversity rules: no category, company, country or region allowed to crowd out the rest, and commercial
//            announcements capped. A story below the minimum is never selected to meet the quota. Breaking stories
//            (very high score, high confidence) may go beyond the target, up to a daily limit.
import { z } from 'zod';
import type { Db } from '../db.js';
import type { Ai } from '../ai/llm.js';
import { getPrompt } from '../ai/prompts.js';
import { DIMENSIONS, budgetGate, type NewsSettings, type Dimension } from './config.js';
import { storyItems, regionsOf, tokens } from './stages.js';

const SENSITIVITY = ['legal', 'political', 'allegation', 'conflicting', 'health', 'security'] as const;
const dim = z.number().min(0).max(10);
export const assessmentSchema = (categories: string[], tags: string[]) => z.object({
  assessments: z.array(z.object({
    id: z.string(),
    is_news: z.boolean(),
    not_news_reason: z.enum(['promotional', 'opinion_or_explainer', 'not_ai', 'old_or_recycled', 'trivial', 'event_listing', 'unclear', 'none']),
    headline_en: z.string().max(200),
    scores: z.object(Object.fromEntries(DIMENSIONS.map((d) => [d, dim])) as Record<Dimension, typeof dim>),
    confidence: z.enum(['high', 'medium', 'low']),
    confidence_reason: z.string().max(300),
    category: z.enum(categories as [string, ...string[]]),
    tags: z.array(z.enum(tags as [string, ...string[]])).max(4),
    countries: z.array(z.string().max(12)).max(8),
    event_date: z.string().max(40).nullable(),
    sensitivity: z.array(z.enum(SENSITIVITY)).max(6),
    organisations: z.array(z.string().max(80)).max(6),
    reason: z.string().max(400),
  })),
});

/** Model output is checked field by field: a malformed value is dropped, not allowed to fail the whole batch. */
export const cleanDate = (d: string | null | undefined) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d.trim()) && !Number.isNaN(Date.parse(d.trim())) ? d.trim() : null);
export const cleanCountries = (xs: string[]) => [...new Set(xs.map((x) => x.trim().toUpperCase()).map((x) => (x === 'UK' ? 'GB' : x)).filter((x) => /^([A-Z]{2}|EU|INT)$/.test(x)))];

export function weightedScore(scores: Record<Dimension, number>, weights: Record<Dimension, number>) {
  const total = DIMENSIONS.reduce((a, d) => a + (weights[d] ?? 0), 0) || 1;
  return Math.round(DIMENSIONS.reduce((a, d) => a + (scores[d] ?? 0) * (weights[d] ?? 0), 0) / total * 10 * 10) / 10;   // 0–100
}

export async function activeTaxonomy(db: Db) {
  const categories = (await db.query<{ slug: string; name: string; description: string }>(`SELECT slug, name, description FROM news_categories WHERE active ORDER BY ord`)).rows;
  const tags = (await db.query<{ slug: string; name: string; category: string | null }>(`SELECT slug, name, category FROM news_tags WHERE active ORDER BY slug`)).rows;
  return { categories, tags };
}

/** Stage 5 for up to `assessPerCycle` stories: those above the pre-score that were never assessed, or whose cluster grew. */
export async function assessStories(db: Db, ai: Ai, s: NewsSettings, opts: { ids?: string[] } = {}) {
  const t = s.thresholds;
  const due = opts.ids?.length
    ? (await db.query<{ id: string }>(`SELECT id FROM news_stories WHERE id = ANY($1::uuid[])`, [opts.ids])).rows
    : (await db.query<{ id: string }>(`SELECT s.id FROM news_stories s WHERE s.status IN ('discovered','assessed') AND s.filter_reason IS NULL AND s.first_seen_at > now() - interval '4 days'
        AND (s.assessed_at IS NULL OR (SELECT count(*) FROM news_items i WHERE i.story_id = s.id) > s.assessed_items * 1.5 + 1) AND s.assess_misses < 3
      ORDER BY s.score DESC, s.first_seen_at DESC LIMIT $1`, [t.assessPerCycle])).rows;
  if (!due.length) return { assessed: 0, calls: 0, notNews: 0 };
  const { categories, tags } = await activeTaxonomy(db);
  const schema = assessmentSchema(categories.map((c) => c.slug), tags.map((x) => x.slug));
  const prompt = await getPrompt(db, 'news-assessor');
  let assessed = 0, calls = 0, notNews = 0;
  for (let i = 0; i < due.length; i += t.assessBatch) {
    const batch = due.slice(i, i + t.assessBatch);
    const packs = [];
    for (const b of batch) {
      const items = (await storyItems(db, b.id)).slice(0, 4);
      packs.push({ id: b.id, n: items.length, candidate: { id: b.id, independent_sources: new Set(items.map((x) => x.source_id)).size,
        items: items.map((x) => ({ publisher: x.source, kind: x.category, tier: x.tier, language: x.language, country: x.country, date: new Date(x.published_at).toISOString().slice(0, 10),
          headline: x.title.slice(0, 300), excerpt: (x.summary ?? '').slice(0, 360) })) } });
    }
    await budgetGate(db, s, s.models.assess);
    const r = await ai.json({
      task: 'news.assess', prompt, schema, model: s.models.assess ?? undefined, effort: 'low', maxTokens: 1200 + 450 * batch.length, timeoutMs: s.generation.timeoutMs,
      providers: s.models.fallback ? undefined : ['openai'], ref: `assess:${batch.length}`,
      input: { today: new Date().toISOString().slice(0, 10), categories: categories.map((c) => ({ id: c.slug, name: c.name, covers: c.description })), tags: tags.map((x) => x.slug), candidates: packs.map((p) => p.candidate) },
    });
    calls++;
    const answered = new Set(r.data.assessments.map((x) => x.id));
    const missed = batch.map((b) => b.id).filter((id) => !answered.has(id));
    if (missed.length) await db.query(`UPDATE news_stories SET assess_misses = assess_misses + 1 WHERE id = ANY($1::uuid[])`, [missed]);
    for (const raw of r.data.assessments) {
      const a = { ...raw, countries: cleanCountries(raw.countries), event_date: cleanDate(raw.event_date), headline_en: raw.headline_en.replace(/\s*\((duplicate|analysis|opinion|update)\)\s*$/i, '') };
      const p = packs.find((x) => x.id === a.id);
      if (!p) continue;   // an id the model invented is ignored
      const score = a.is_news ? weightedScore(a.scores, s.weights) : 0;
      if (!a.is_news) notNews++;
      await db.query(`UPDATE news_stories SET status = CASE WHEN status = 'discovered' THEN 'assessed' ELSE status END, editorial_score = $2, dims = $3::jsonb, confidence = $4,
          assessment = $5::jsonb, assessed_at = now(), assessed_items = $6, category = coalesce(category, $7), tags = CASE WHEN cardinality(tags) = 0 THEN $8 ELSE tags END,
          jurisdictions = CASE WHEN cardinality(jurisdictions) = 0 THEN $9 ELSE jurisdictions END, regions = $10, sensitivity = $11, event_date = coalesce(event_date, $12::date),
          reject_reason = CASE WHEN $13 THEN NULL ELSE $14 END, updated_at = now() WHERE id = $1`,
        [a.id, score, JSON.stringify(a.scores), a.confidence, JSON.stringify({ headline_en: a.headline_en, reason: a.reason, confidence_reason: a.confidence_reason, organisations: a.organisations, is_news: a.is_news, not_news_reason: a.not_news_reason, model: r.model, prompt_version: r.promptVersion }),
          p.n, a.category, a.tags, a.countries, regionsOf(a.countries), a.sensitivity, a.event_date, a.is_news, a.is_news ? null : `not news: ${a.not_news_reason}`]);
      // The English headline helps search and clustering; the original stays in news_items.title.
      await db.query(`UPDATE news_items SET title_en = $2 WHERE story_id = $1 AND title_en IS NULL AND coalesce(language, 'en') <> 'en'`, [a.id, a.headline_en]);
      assessed++;
    }
  }
  return { assessed, calls, notNews };
}

// ------------------------------------------------------------------ selection
const CONF = { high: 3, medium: 2, low: 1 } as const;
export interface Pick { id: string; score: number; category: string | null; countries: string[]; regions: string[]; orgs: string[]; commercial: boolean; breaking: boolean; headline: string }

/** Choose from `cands` (best first) given what is already chosen today. Pure function: the rules in one place. */
export function choose(cands: Pick[], already: Pick[], s: NewsSettings) {
  const chosen: Pick[] = [];
  const all = () => [...already, ...chosen];
  const count = (f: (p: Pick) => boolean) => all().filter(f).length;
  let breakingUsed = already.filter((p) => p.breaking).length;
  for (const c of cands) {
    const total = all().length;
    const overTarget = total >= s.edition.target;
    if (total >= s.edition.max) break;
    if (overTarget && !(c.breaking && breakingUsed < s.edition.breakingMax)) continue;
    // Diversity: a second story from the same organisation, or a third from the same category, country or region,
    // must clearly outscore the alternatives (it needs 10 more points than the threshold).
    let penalty = 0;
    if (c.orgs.some((o) => count((p) => p.orgs.includes(o)) >= 1)) penalty += 12;
    if (c.category && count((p) => p.category === c.category) >= 2) penalty += 8;
    if (c.countries.some((k) => count((p) => p.countries.includes(k)) >= 2)) penalty += 6;
    if (c.regions.length && c.regions.every((r) => count((p) => p.regions.includes(r)) >= 3)) penalty += 6;
    if (c.commercial && count((p) => p.commercial) >= Math.max(1, Math.floor(s.edition.target * 0.4))) penalty += 10;   // commercial news must not dominate
    if (all().some((p) => sameEvent(p.headline, c.headline))) continue;
    if (c.score - penalty < s.thresholds.minScore) continue;
    chosen.push(c);
    if (overTarget && c.breaking) breakingUsed++;
  }
  return chosen;
}
const sameEvent = (a: string, b: string) => { const x = tokens(a), y = tokens(b); let i = 0; for (const w of x) if (y.has(w)) i++; return i >= 3 && i / Math.min(x.size, y.size) >= 0.6; };

const toPick = (r: any): Pick => ({ id: r.id, score: Number(r.editorial_score ?? 0) + Number(r.priority ?? 0) * 3, category: r.category, countries: r.jurisdictions ?? [], regions: r.regions ?? [],
  orgs: (r.assessment?.organisations ?? []).map((o: string) => o.toLowerCase()), commercial: ['business', 'technology'].includes(r.category) && !!r.company_only,
  breaking: Number(r.editorial_score ?? 0) >= r.breaking_score && r.confidence === 'high', headline: r.assessment?.headline_en ?? r.headline ?? '' });

/** Stage 6: select today's stories. Returns the ids moved to 'selected'. */
export async function selectStories(db: Db, s: NewsSettings, by = 'editorial engine') {
  const min = CONF[s.thresholds.minConfidence];
  const q = `SELECT s.id, s.editorial_score, s.priority, s.category, s.jurisdictions, s.regions, s.assessment, s.headline, s.confidence, $1::real AS breaking_score,
      NOT EXISTS (SELECT 1 FROM news_items i JOIN news_sources x ON x.id = i.source_id WHERE i.story_id = s.id AND coalesce(x.category, '') <> 'company') AS company_only
    FROM news_stories s`;
  const already = (await db.query<any>(`${q} WHERE (s.selected_at >= date_trunc('day', now()) OR s.published_at >= date_trunc('day', now())) AND s.status NOT IN ('rejected','duplicate')`, [s.thresholds.breakingScore])).rows.map(toPick);
  const cands = (await db.query<any>(`${q} WHERE s.status = 'assessed' AND s.editorial_score IS NOT NULL AND s.assessed_at > now() - interval '48 hours'
      AND CASE s.confidence WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END >= $2
    ORDER BY s.editorial_score + s.priority * 3 DESC LIMIT 60`, [s.thresholds.breakingScore, min])).rows.map(toPick);
  const chosen = choose(cands, already, s);
  for (const c of chosen) {
    await db.query(`UPDATE news_stories SET status = 'selected', selected_at = now(), selected_by = $2, breaking = $3, updated_at = now() WHERE id = $1 AND status = 'assessed'`, [c.id, by, c.breaking]);
  }
  return { selected: chosen.map((c) => c.id), alreadyToday: already.length, candidates: cands.length };
}
