// News desk — where editors decide what AI Policy News publishes. Mounted at /admin/api/desk (roles: admin, editor).
// A story is public only after an editor accepts it. Editors can edit any field first; edits are recorded.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { NEWS_TOPICS, NEWS_KINDS, draftStory, runNewsPipeline, illustrate, imageCandidates } from '../news/pipeline.js';
import { AiUnavailable, loadPrompt } from '../ai/llm.js';

const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
const PAGE = 20;

const editSchema = z.object({
  headline: z.string().trim().min(10).max(90),
  dek: z.string().trim().min(10).max(320),
  why_it_matters: z.string().trim().max(240),
  body: z.string().trim().max(2400),
  kind: z.enum(NEWS_KINDS),
  jurisdictions: z.array(z.string().regex(/^([A-Z]{2}|EU|INT)$/)).max(8),
  topics: z.array(z.enum(NEWS_TOPICS)).max(6),
}).partial().strict();

export function newsDesk(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();

  const withItems = async (ids: string[]) => {
    if (!ids.length) return new Map<string, any[]>();
    const { rows } = await db.query<any>(`SELECT i.story_id, i.id, i.title, i.url, i.published_at, x.name AS source, x.tier, x.category, t.status AS text_status
      FROM news_items i JOIN news_sources x ON x.id = i.source_id LEFT JOIN news_item_texts t ON t.item_id = i.id
      WHERE i.story_id = ANY($1::uuid[]) ORDER BY x.tier, i.published_at`, [ids]);
    const m = new Map<string, any[]>();
    for (const r of rows) { const a = m.get(r.story_id) ?? []; a.push({ ...r, published_at: iso(r.published_at) }); m.set(r.story_id, a); }
    return m;
  };

  app.get('/stories', async (c) => {
    const q = c.req.query();
    const status = ['proposed', 'published', 'rejected', 'candidate'].includes(q.status ?? '') ? q.status! : 'proposed';
    const where = ['status = $1'], params: unknown[] = [status];
    if (q.ai === '1') where.push('rejected_by_ai'); if (q.ai === '0') where.push('NOT rejected_by_ai');
    if (q.q) { params.push(`%${q.q.trim().slice(0, 80).replace(/[%_\\]/g, (m) => '\\' + m)}%`); where.push(`headline ILIKE $${params.length}`); }
    const p = Math.max(1, Number(q.page) || 1);
    const order = status === 'published' ? 'published_at DESC' : status === 'candidate' ? 'score DESC, first_seen_at DESC' : 'significance DESC NULLS LAST, updated_at DESC';
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM news_stories WHERE ${where.join(' AND ')}`, params)).rows[0]!.n;
    const { rows } = await db.query<any>(`SELECT * FROM news_stories WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ${PAGE} OFFSET ${(p - 1) * PAGE}`, params);
    const items = await withItems(rows.map((r) => r.id));
    const counts = Object.fromEntries((await db.query<{ status: string; n: number }>(`SELECT status, count(*)::int AS n FROM news_stories GROUP BY status`)).rows.map((r) => [r.status, r.n]));
    return c.json({
      items: rows.map((r) => ({ ...r, first_seen_at: iso(r.first_seen_at), updated_at: iso(r.updated_at), decided_at: iso(r.decided_at), published_at: iso(r.published_at), items: items.get(r.id) ?? [] })),
      total, page: p, pageSize: PAGE, counts, ai: deps.ai?.status() ?? null,
    });
  });

  const load = async (id: string) => (/^[0-9a-f-]{36}$/i.test(id) ? (await db.query<any>('SELECT * FROM news_stories WHERE id = $1', [id])).rows[0] ?? null : null);

  app.put('/stories/:id', async (c) => {
    const s = await load(c.req.param('id'));
    if (!s) return c.json({ error: 'not_found' }, 404);
    const body = editSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')) }, 400);
    const cols = Object.keys(body.data) as (keyof typeof body.data)[];
    if (cols.length) await db.query(`UPDATE news_stories SET ${cols.map((k, i) => `${k} = $${i + 2}`).join(', ')}, edited = true, updated_at = now() WHERE id = $1`, [s.id, ...cols.map((k) => body.data[k])]);
    await audit(deps, c.get('staff'), 'edited a news story', (body.data.headline ?? s.headline ?? '').slice(0, 120));
    return c.json({ ok: true });
  });

  app.post('/stories/:id/accept', async (c) => {
    const s = await load(c.req.param('id'));
    if (!s) return c.json({ error: 'not_found' }, 404);
    if (!['proposed', 'rejected', 'candidate'].includes(s.status)) return c.json({ error: 'wrong_status' }, 409);
    if (!s.headline || !s.dek) return c.json({ error: 'incomplete', missing: ['A headline and a summary'] }, 400);
    await db.query(`UPDATE news_stories SET status = 'published', decided_by = $2, decided_at = now(), published_at = now(), updated_at = now() WHERE id = $1`, [s.id, c.get('staff').name]);
    await audit(deps, c.get('staff'), 'published a news story', s.headline.slice(0, 120), { edited: s.edited, grounding_ok: s.grounding?.ok ?? null });
    return c.json({ ok: true });
  });

  app.post('/stories/:id/reject', async (c) => {
    const body = z.object({ reason: z.string().trim().min(2).max(300) }).strict().safeParse(await readJson(c));
    const s = await load(c.req.param('id'));
    if (!body.success || !s) return c.json({ error: body.success ? 'not_found' : 'reason_required' }, body.success ? 404 : 400);
    await db.query(`UPDATE news_stories SET status = 'rejected', reject_reason = $2, rejected_by_ai = false, decided_by = $3, decided_at = now(), updated_at = now() WHERE id = $1`, [s.id, body.data.reason, c.get('staff').name]);
    await audit(deps, c.get('staff'), 'rejected a news story', (s.headline ?? s.id).slice(0, 120), { reason: body.data.reason });
    return c.json({ ok: true });
  });

  app.post('/stories/:id/unpublish', async (c) => {
    const s = await load(c.req.param('id'));
    if (!s || s.status !== 'published') return c.json({ error: 'not_found' }, 404);
    await db.query(`UPDATE news_stories SET status = 'proposed', published_at = NULL, updated_at = now() WHERE id = $1`, [s.id]);
    await audit(deps, c.get('staff'), 'took a news story off the website', s.headline.slice(0, 120));
    return c.json({ ok: true });
  });

  app.post('/stories/:id/redraft', async (c) => {
    const s = await load(c.req.param('id'));
    if (!s) return c.json({ error: 'not_found' }, 404);
    if (!deps.ai) return c.json({ error: 'ai_unavailable' }, 503);
    try { await draftStory(db, deps.ai, s.id, deps.newsFetcher ?? fetch); } catch (e) { return c.json({ error: e instanceof AiUnavailable ? 'ai_unavailable' : 'ai_failed' }, 503); }
    await audit(deps, c.get('staff'), 'asked AI to redraft a news story', (s.headline ?? s.id).slice(0, 120));
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------- pictures
  /** The story's picture and the alternatives: AI illustration, or a preview image published by one of its sources. */
  app.get('/stories/:id/images', async (c) => {
    const s = await load(c.req.param('id'));
    if (!s) return c.json({ error: 'not_found' }, 404);
    return c.json({ current: s.image ?? null, candidates: await imageCandidates(db, s.id), canGenerate: !!deps.ai?.image });
  });
  app.get('/stories/:id/picture', async (c) => {
    if (!/^[0-9a-f-]{36}$/i.test(c.req.param('id'))) return c.json({ error: 'not_found' }, 404);
    const img = (await db.query<{ mime: string; data: Buffer | Uint8Array }>('SELECT mime, data FROM news_images WHERE story_id = $1', [c.req.param('id')])).rows[0];
    if (!img) return c.json({ error: 'not_found' }, 404);
    return c.body(Buffer.from(img.data), 200, { 'Content-Type': img.mime, 'Cache-Control': 'private, max-age=60' });
  });
  app.post('/stories/:id/image', async (c) => {
    const body = z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('generate'), brief: z.string().trim().min(5).max(300).optional() }),
      z.object({ kind: z.literal('source'), url: z.string().url().max(800) }),
      z.object({ kind: z.literal('none') }),
    ]).safeParse(await readJson(c));
    const s = await load(c.req.param('id'));
    if (!body.success || !s) return c.json({ error: s ? 'invalid' : 'not_found' }, s ? 400 : 404);
    const d = body.data;
    if (d.kind === 'generate') {
      if (!deps.ai?.image) return c.json({ error: 'ai_unavailable' }, 503);
      try { const image = await illustrate(db, deps.ai, s.id, d.brief ?? s.headline ?? 'AI policy'); await audit(deps, c.get('staff'), 'created an illustration for a news story', (s.headline ?? '').slice(0, 120)); return c.json({ image }); }
      catch { return c.json({ error: 'ai_failed' }, 503); }
    }
    if (d.kind === 'source') {
      const cand = (await imageCandidates(db, s.id)).find((x) => x.url === d.url);
      if (!cand) return c.json({ error: 'invalid' }, 400);
      const image = { kind: 'source', url: cand.url, credit: `Image: ${cand.publisher}`, page: cand.page, alt: s.headline ?? '' };
      await db.query('UPDATE news_stories SET image = $2::jsonb, updated_at = now() WHERE id = $1', [s.id, JSON.stringify(image)]);
      await audit(deps, c.get('staff'), 'used a publisher’s image for a news story', `${cand.publisher} · ${(s.headline ?? '').slice(0, 80)}`);
      return c.json({ image });
    }
    await db.query('UPDATE news_stories SET image = NULL, updated_at = now() WHERE id = $1', [s.id]);
    return c.json({ image: null });
  });

  /** The exact instructions the AI follows when it writes a story (api/prompts/news-editor.md). */
  app.get('/prompt', (c) => { const p = loadPrompt('news-editor'); return c.json({ name: p.name, version: p.version, text: p.text, model: deps.ai?.status().providers.find((x) => x.configured)?.model ?? null }); });

  /** Group, score and draft now (the scheduler does this after each collection). Drafts at most five stories. */
  app.post('/run', async (c) => {
    const r = await runNewsPipeline(db, deps.ai ?? null, deps.newsFetcher ?? fetch, { limit: 5 });
    await audit(deps, c.get('staff'), 'ran the news desk pipeline now', null, r);
    return c.json(r);
  });

  return app;
}
