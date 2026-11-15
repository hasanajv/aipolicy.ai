// Public experiment endpoints for the website and the app (respondents).
//   GET  /v1/experiments                  live studies: slug, title, summary, minutes
//   POST /v1/experiments/:slug/start      assigns a version and returns what to show, plus a signed token
//   POST /v1/experiments/:slug/responses  the answers, with that token
//
// Respondents are anonymous. No IP, no device data, no cookies. The token binds an answer set to the version the
// server assigned (a respondent cannot pick a version) and can be used once. Submission time is stored to the day.
import crypto from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import { guard, readJson, type Deps, type Env } from '../app.js';
import { hit } from '../ratelimit.js';
import { hmac } from '../crypto.js';
import { checkAnswers, durationBucket, questionsFor, type Design } from '../experiments/design.js';

const TOKEN_HOURS = 3;
const shuffle = <T>(a: T[]) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [b[i], b[j]] = [b[j]!, b[i]!]; } return b; };

export function experimentRoutes(deps: Deps) {
  const { db, cfg } = deps;
  const app = new Hono<Env>();
  const sign = (payload: string) => hmac(cfg.hashSecret, `experiment-token|${payload}`);
  const live = async (slug: string) => (/^[a-z0-9-]{1,60}$/.test(slug)
    ? (await db.query<any>(`SELECT * FROM experiments WHERE slug = $1 AND status = 'live'`, [slug])).rows[0] ?? null : null);

  app.get('/', async (c) => {
    const { rows } = await db.query<any>(`SELECT slug, title, summary, minutes, jurisdictions FROM experiments WHERE status = 'live' ORDER BY launched_at DESC`);
    c.header('Cache-Control', 'public, max-age=60');
    return c.json({ items: rows });
  });

  app.post('/:slug/start', async (c) => {
    if (!(await hit(db, cfg.hashSecret, 'exp-start', c.get('clientKey'), 30, 60))) return c.json({ error: 'rate_limited' }, 429);
    const e = await live(c.req.param('slug'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const d = e.design as Design;
    // Balanced assignment: the version with the fewest responses so far; ties broken at random.
    const counts = new Map((await db.query<{ condition: string; n: number }>('SELECT condition, count(*)::int AS n FROM experiment_responses WHERE experiment_id = $1 GROUP BY condition', [e.id])).rows.map((r) => [r.condition, r.n]));
    const min = Math.min(...d.conditions.map((v) => counts.get(v.id) ?? 0));
    const pool = d.conditions.filter((v) => (counts.get(v.id) ?? 0) === min);
    const v = pool[crypto.randomInt(pool.length)]!;
    const payload = `${e.id}.${v.id}.${Date.now()}.${crypto.randomBytes(9).toString('base64url')}`;
    return c.json({
      slug: e.slug, title: e.title, summary: e.summary, minutes: e.minutes, consent: e.consent_text, thanks: e.thanks_text,
      intro: v.intro,
      questions: questionsFor(d, v.id).map((q) => ({ id: q.id, type: q.type, prompt: q.prompt, help: q.help, required: q.required,
        options: q.options ? (q.randomize ? shuffle(q.options) : q.options) : undefined, scale: q.scale })),
      token: `${payload}.${sign(payload)}`,
    });
  });

  const submitSchema = z.object({
    token: z.string().max(300),
    answers: z.record(z.string(), z.unknown()),
    meta: z.object({ channel: z.enum(['web', 'app']).optional(), durationSec: z.number().optional() }).strict().optional(),
    captchaToken: z.string().max(4096).optional(),
  }).strict();

  app.post('/:slug/responses', async (c) => {
    const body = submitSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const blocked = await guard(c, deps, 'exp-submit', 10, 60, body.data.captchaToken);
    if (blocked) return blocked;
    const e = await live(c.req.param('slug'));
    if (!e) return c.json({ error: 'closed' }, 410);
    const parts = body.data.token.split('.');
    if (parts.length !== 5) return c.json({ error: 'invalid_token' }, 400);
    const payload = parts.slice(0, 4).join('.');
    const [expId, version, issued] = parts as [string, string, string];
    const expected = Buffer.from(sign(payload)), given = Buffer.from(parts[4]!);
    const good = given.length === expected.length && crypto.timingSafeEqual(given, expected);
    if (!good || expId !== e.id || Date.now() - Number(issued) > TOKEN_HOURS * 3_600_000) return c.json({ error: 'invalid_token' }, 400);
    const checked = checkAnswers(e.design as Design, version, body.data.answers);
    if (!checked.ok) return c.json({ error: 'invalid_answers', detail: checked.error }, 400);
    // One submission per token.
    const used = await db.query('INSERT INTO idempotency_keys (key_hash) VALUES ($1) ON CONFLICT DO NOTHING RETURNING key_hash', [hmac(cfg.hashSecret, `exp-token|${payload}`)]);
    if (!used.rows.length) return c.json({ error: 'already_submitted' }, 409);
    const meta = { channel: body.data.meta?.channel ?? 'web', durationBucketSec: durationBucket(body.data.meta?.durationSec) };
    await db.query('INSERT INTO experiment_responses (experiment_id, condition, answers, meta) VALUES ($1,$2,$3::jsonb,$4::jsonb)', [e.id, version, JSON.stringify(checked.answers), JSON.stringify(meta)]);
    return c.json({ ok: true, thanks: e.thanks_text }, 201);
  });

  return app;
}
