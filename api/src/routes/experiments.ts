// Public experiment endpoints for the website and the app (respondents).
//   GET  /v1/experiments                         studies in full launch, paused studies, studies announced as upcoming
//                                                (title, description, who can take part, duration, planned opening —
//                                                never the questions), and closed studies with published results
//   POST /v1/experiments/:slug/decline           "I do not agree" on the consent screen: a count only
//   POST /v1/experiments/:slug/progress          an anonymous count of how many people reached a screen (drop-off)
//   GET  /v1/experiments/announcements           newly launched studies to announce (pop-up, news item)
//   POST /v1/experiments/:slug/start             assigns a version (balanced, quota-aware); returns what to show + a signed token
//   POST /v1/experiments/:slug/responses         the answers, with that token → stored with quality flags
//   GET  /v1/experiments/:slug/protocol          the pre-registration (after approval): question, hypotheses, plan, fingerprint
//   GET  /v1/experiments/:slug/results           published results (aggregates only; small groups hidden)
//   POST /v1/experiments/preview/:key/start      private preview of any draft (nothing is stored)
//   POST /v1/experiments/preview/:key/responses  checks the answers like a real submission, stores nothing
//
// Respondents are anonymous: no IP, no device data, no cookies. The token binds an answer set to the version the
// server assigned and to the random seed that drew the respondent's choice tasks or cards; it can be used once.
import crypto from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import { guard, readJson, type Deps, type Env } from '../app.js';
import { armCode, armFromCode } from '../experiments/token.js';
import { hit } from '../ratelimit.js';
import { hmac } from '../crypto.js';
import { checkAnswers, durationBucket, isSpeeder, normalise, present, questionsFor, type Design } from '../experiments/design.js';
import { analyse, othersAnswered } from '../experiments/stats.js';
import { isScreen } from '../experiments/funnel.js';
import { builtInInterface, isLang, langName, languageStatus, localise, offeredLanguages, type Lang } from '../experiments/i18n.js';
import { textDirection } from '../experiments/languages.js';
import { interfaceStates, uiFor, withInterfaces } from '../experiments/interface-store.js';

const TOKEN_HOURS = 3;
// Limits per network address and hour. Colleagues in one office share an address (and studies are sent to offices), so
// these allow a whole team to take part within the hour while still stopping a flood. A screen report is one small call;
// a respondent sends a few dozen.
const LIMIT = { start: 150, submit: 100, progress: 6000 };
const OTHERS_MIN = 20;          // "how others answered" appears once this many have answered
const source = (s: unknown) => (typeof s === 'string' && /^[a-z0-9-]{1,24}$/.test(s) ? s : 'direct');
const respondentCode = () => 'R-' + Array.from(crypto.randomBytes(6), (b) => '23456789ABCDEFGHJKMNPQRSTVWXYZ'[b % 30]).join('');

export function experimentRoutes(deps: Deps) {
  const { db, cfg } = deps;
  const app = new Hono<Env>();
  const sign = (payload: string) => hmac(cfg.hashSecret, `experiment-token|${payload}`);
  // The assigned version travels in the token as an opaque code, not as its id (QA F19; experiments/token.ts).
  const armOf = (e: any, seed: string, code: string) => armFromCode(cfg.hashSecret, e.id, seed, code, normalise(e.design).conditions.map((x) => x.id));
  const tokenFor = (e: any, version: string, seed: string, src: string) => { const payload = `${e.id}.${armCode(cfg.hashSecret, e.id, seed, version)}.${Date.now()}.${seed}.${src}`; return `${payload}.${sign(payload)}`; };
  // With the interface translations attached: a language without built-in runner strings is offered only when they are complete.
  const bySlug = async (slug: string, statuses: string[]) => withInterfaces(db, /^[a-z0-9-]{1,60}$/.test(slug)
    ? (await db.query<any>(`SELECT * FROM experiments WHERE slug = $1 AND status = ANY($2::text[])`, [slug, statuses])).rows[0] ?? null : null);
  const byPreview = async (key: string) => withInterfaces(db, /^[A-Za-z0-9_-]{20,64}$/.test(key)
    ? (await db.query<any>(`SELECT * FROM experiments WHERE preview_key = $1 AND status <> 'closed'`, [key])).rows[0] ?? null : null);

  app.get('/', async (c) => {
    const CARD = `e.slug, e.title, e.summary, e.minutes, e.duration_text, e.eligibility, e.jurisdictions, e.design->>'format' AS format, e.planned_close_on::text AS closes_on,
      e.language, e.consent_text, e.thanks_text, e.design, e.translations`;
    // Only what a card needs leaves the server: never the design, the consent text or the translations. `languages` lists what a respondent can choose.
    const interfaces = await interfaceStates(db);
    const card = ({ design, translations, consent_text, thanks_text, language, ...x }: any) => ({ ...x, format: x.format ?? 'survey',
      target_at_least: design?.settings?.autoClose === false, languages: offeredLanguages({ ...x, design, translations, consent_text, thanks_text, language, interfaces }) });
    const live = (await db.query<any>(`SELECT ${CARD}, e.target_n,
        (SELECT count(*)::int FROM experiment_responses r WHERE r.experiment_id = e.id AND NOT r.pilot) AS responses
      FROM experiments e WHERE e.status = 'live' AND coalesce(e.phase, 'full') = 'full' ORDER BY coalesce(e.full_launched_at, e.launched_at) DESC`)).rows;
    // Paused after a full launch: still listed, but nobody can start.
    const paused = (await db.query<any>(`SELECT ${CARD} FROM experiments e WHERE e.status = 'paused' AND coalesce(e.phase, 'full') = 'full' ORDER BY e.updated_at DESC`)).rows;
    // Announced as upcoming by the owner, and not yet fully launched (a soft launch stays link-only). Only what a card needs.
    const upcoming = (await db.query<any>(`SELECT ${CARD}, e.planned_full_on::text AS opens_on FROM experiments e
      WHERE e.announce_upcoming AND (e.status IN ('draft', 'review', 'approved') OR (e.status IN ('live', 'paused') AND e.phase = 'soft'))
      ORDER BY e.planned_full_on NULLS LAST, e.created_at`)).rows;
    const results = (await db.query<any>(`SELECT slug, title, results_summary AS summary, design->>'format' AS format, results_published_at,
        (SELECT count(*)::int FROM experiment_responses r WHERE r.experiment_id = e.id) AS responses
      FROM experiments e WHERE e.status = 'closed' AND e.results_public ORDER BY e.results_published_at DESC LIMIT 20`)).rows;
    c.header('Cache-Control', 'public, max-age=60');
    return c.json({ items: live.map(card), paused: paused.map(card), upcoming: upcoming.map(card), results: results.map((e) => ({ ...e, format: e.format ?? 'survey', results_published_at: e.results_published_at && new Date(e.results_published_at).toISOString() })) });
  });

  /** Studies in full launch that chose to be announced (pop-up and/or news item), newest first, for 30 days. */
  app.get('/announcements', async (c) => {
    const rows = (await db.query<any>(`SELECT slug, title, summary, minutes, design->>'format' AS format, full_launched_at, announce
      FROM experiments WHERE status = 'live' AND phase = 'full' AND full_launched_at > now() - interval '30 days'
        AND (coalesce((announce->>'banner')::boolean, false) OR coalesce((announce->>'news')::boolean, false))
      ORDER BY full_launched_at DESC LIMIT 5`)).rows;
    c.header('Cache-Control', 'public, max-age=120');
    return c.json({ items: rows.map((e) => ({ slug: e.slug, title: e.title, summary: e.summary, minutes: e.minutes, format: e.format ?? 'survey',
      launched_at: new Date(e.full_launched_at).toISOString(), banner: !!e.announce?.banner, news: !!e.announce?.news })) });
  });

  /** Picks the version with the fewest responses (ties at random), skipping versions whose quota is full. */
  async function assign(e: any) {
    const d = normalise(e.design);
    const counts = new Map((await db.query<{ condition: string; n: number }>('SELECT condition, count(*)::int AS n FROM experiment_responses WHERE experiment_id = $1 AND NOT pilot GROUP BY condition', [e.id])).rows.map((r) => [r.condition, r.n]));
    const open = d.conditions.filter((v) => !d.settings.quotaPerVersion || (counts.get(v.id) ?? 0) < d.settings.quotaPerVersion);
    if (!open.length) return null;
    // 'simple': every open version with equal probability, independently for each respondent (the browser has no say).
    if (d.settings.allocation === 'simple') return open[crypto.randomInt(open.length)]!;
    const min = Math.min(...open.map((v) => counts.get(v.id) ?? 0));
    const pool = open.filter((v) => (counts.get(v.id) ?? 0) === min);
    return pool[crypto.randomInt(pool.length)]!;
  }

  /** The same "random" order of shuffled options in every language: drawn from the respondent's seed, not afresh. */
  const seededShuffle = (seed: string) => { let n = 0; return <T>(a: T[]) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = crypto.createHash('sha256').update(`${seed}|shuffle|${n++}`).digest().readUInt32LE(0) % (i + 1); [b[i], b[j]] = [b[j]!, b[i]!]; } return b; }; };

  /** What the respondent's screen needs: the study in its source language, plus the same screens in every other offered language. */
  async function screen(e: any, v: { id: string; intro: string }, seed: string, langs: Lang[] = offeredLanguages(e)) {
    const src = (isLang(e.language) ? e.language : 'en') as Lang;
    const one = (lang: Lang) => screen1(lang === src ? e : localise(e, lang), v.id, seed);
    const others = langs.filter((l) => l !== src);
    // The runner's own words for languages it has no built-in strings for (it falls back to English per missing key).
    const ui = await uiFor(db, [src, ...others].filter((l) => !builtInInterface(l)));
    return { ...one(src), language: src, languages: [src, ...others].map((code) => ({ code, name: langName(code), dir: textDirection(code) })), ...(others.length ? { i18n: Object.fromEntries(others.map((l) => [l, one(l)])) } : {}),
      ...(Object.keys(ui).length ? { ui } : {}) };
  }
  function screen1(e: any, vid: string, seed: string) {
    const d = normalise(e.design), v = d.conditions.find((x) => x.id === vid)!;
    const shuffle = seededShuffle(seed), prof = new Map<string, any>((e._profile ?? []).map((q: any) => [q.id, q]));
    return {
      slug: e.slug, title: e.title, summary: e.summary, minutes: e.minutes, durationText: e.duration_text || null, eligibility: e.eligibility || null, consent: v.consent || e.consent_text, thanks: e.thanks_text,
      gates: d.settings.gates !== false, ineligible: d.settings.ineligible ?? null,
      format: d.format, intro: v.intro, preregistered: !!e.prereg_hash,
      consentChoice: d.settings.consent ?? null, markOptional: d.settings.markOptional !== false, showResults: d.settings.showResults !== false,
      questions: questionsFor(d, v.id).map((q) => present(prof.get(q.id) ?? q, seed, shuffle, v.id)),
    };
  }

  const startBody = z.object({ source: z.string().max(40).optional() }).strict().optional();
  const reach = (id: string, screenId: string, pilot: boolean) => db.query(`INSERT INTO experiment_screens (experiment_id, screen, pilot, n) VALUES ($1,$2,$3,1)
    ON CONFLICT (experiment_id, screen, pilot) DO UPDATE SET n = experiment_screens.n + 1`, [id, screenId, pilot]);

  app.post('/:slug/start', async (c) => {
    if (!(await hit(db, cfg.hashSecret, 'exp-start', c.get('clientKey'), LIMIT.start, 60))) return c.json({ error: 'rate_limited' }, 429);
    const body = startBody.safeParse(await readJson(c));
    const e = await bySlug(c.req.param('slug'), ['live']);
    if (!e) {
      // Say why, where that is public anyway: paused after a full launch, or announced as upcoming.
      const other = await bySlug(c.req.param('slug'), ['paused', 'draft', 'review', 'approved']);
      if (other?.status === 'paused') return c.json({ error: 'paused', title: other.title }, 409);
      if (other?.announce_upcoming) return c.json({ error: 'not_open_yet', title: other.title,
        opens_on: (await db.query<{ d: string | null }>('SELECT planned_full_on::text AS d FROM experiments WHERE id = $1', [other.id])).rows[0]?.d ?? null }, 404);
      return c.json({ error: 'not_found' }, 404);
    }
    const v = await assign(e);
    if (!v) return c.json({ error: 'full' }, 410);
    const src = source(body.success ? body.data?.source : undefined);
    await db.query(`INSERT INTO experiment_starts (experiment_id, condition, source, n) VALUES ($1,$2,$3,1)
      ON CONFLICT (experiment_id, condition, day, source) DO UPDATE SET n = experiment_starts.n + 1`, [e.id, v.id, src]);
    await reach(e.id, 'consent', e.phase === 'soft');
    if (crypto.randomInt(50) === 0) await db.query(`DELETE FROM experiment_steps WHERE shown_at < now() - interval '1 day'`);   // timing rows of people who never finished
    const seed = crypto.randomBytes(9).toString('base64url');
    // The recruitment link travels in the signed token; the version only as an opaque code.
    return c.json({ ...(await screen(e, v, seed)), token: tokenFor(e, v.id, seed, src) });
  });

  app.post('/preview/:key/start', async (c) => {
    if (!(await hit(db, cfg.hashSecret, 'exp-preview', c.get('clientKey'), 60, 60))) return c.json({ error: 'rate_limited' }, 429);
    const e = await byPreview(c.req.param('key'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const d = normalise(e.design);
    const wanted = new URL(c.req.url).searchParams.get('version');
    const v = d.conditions.find((x) => x.id === wanted) ?? d.conditions[crypto.randomInt(d.conditions.length)]!;
    const seed = crypto.randomBytes(9).toString('base64url');
    // A preview shows every language that has a translation, complete or not, so it can be checked before it is offered.
    const all = languageStatus(e).map((l) => l.code);
    return c.json({ ...(await screen(e, v, seed, all)), preview: true, status: e.status, versions: d.conditions.map((x) => ({ id: x.id, name: x.name })), token: tokenFor(e, v.id, seed, 'preview') });
  });

  const submitSchema = z.object({
    token: z.string().max(300),
    answers: z.record(z.string(), z.unknown()),
    meta: z.object({ channel: z.enum(['web', 'app']).optional(), durationSec: z.number().optional(), language: z.string().max(5).optional(),
      languageSwitches: z.number().int().min(0).max(99).optional() }).strict().optional(),
    captchaToken: z.string().max(4096).optional(),
  }).strict();

  /** Verifies the token; returns [version, seed, payload] or null. */
  function readToken(token: string, e: any) {
    const parts = token.split('.');
    if (parts.length !== 6) return null;
    const payload = parts.slice(0, 5).join('.');
    const [expId, code, issued, seed, src] = parts as [string, string, string, string, string];
    const expected = Buffer.from(sign(payload)), given = Buffer.from(parts[5]!);
    const good = given.length === expected.length && crypto.timingSafeEqual(given, expected);
    if (!good || expId !== e.id || Date.now() - Number(issued) > TOKEN_HOURS * 3_600_000) return null;
    const version = armOf(e, seed, code);
    if (!version) return null;
    return { version, seed, payload, source: src };
  }

  const stepKey = (payload: string) => hmac(cfg.hashSecret, `exp-step|${payload}`);
  /** A screening gate ended the study for this person: counted by reason, and their token is used up. Nothing else is kept. */
  app.post('/:slug/screenout', async (c) => {
    const body = z.object({ token: z.string().max(300), question: z.string().max(24) }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    if (!(await hit(db, cfg.hashSecret, 'exp-decline', c.get('clientKey'), LIMIT.start, 60))) return c.json({ error: 'rate_limited' }, 429);
    const e = await bySlug(c.req.param('slug'), ['live', 'paused']);
    if (!e) return c.json({ ok: true });
    const t = readToken(body.data.token, e), d = normalise(e.design);
    const gate = d.questions.find((q) => q.id === body.data.question)?.gate;
    if (!t || t.source === 'preview' || !gate || d.settings.gates === false) return c.json({ ok: true });
    const used = await db.query('INSERT INTO idempotency_keys (key_hash) VALUES ($1) ON CONFLICT DO NOTHING RETURNING key_hash', [hmac(cfg.hashSecret, `exp-token|${t.payload}`)]);
    if (used.rows.length) {
      await db.query(`INSERT INTO experiment_screenouts (experiment_id, reason, pilot, n) VALUES ($1,$2,$3,1) ON CONFLICT (experiment_id, reason, pilot) DO UPDATE SET n = experiment_screenouts.n + 1`, [e.id, gate.reason, e.phase === 'soft']);
      await db.query('DELETE FROM experiment_steps WHERE token_hash = $1', [stepKey(t.payload)]);
    }
    return c.json({ ok: true });
  });

  /** "I do not agree": the study ends. Only a count is kept (per day and link) — no answers, nothing about the person. */
  app.post('/:slug/decline', async (c) => {
    const body = z.object({ token: z.string().max(300) }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    if (!(await hit(db, cfg.hashSecret, 'exp-decline', c.get('clientKey'), LIMIT.start, 60))) return c.json({ error: 'rate_limited' }, 429);
    const e = await bySlug(c.req.param('slug'), ['live', 'paused']);
    if (!e) return c.json({ ok: true });
    const t = readToken(body.data.token, e);
    if (!t || t.source === 'preview') return c.json({ ok: true });
    // The token is used up: it can neither be counted twice nor be used to submit answers afterwards.
    const used = await db.query('INSERT INTO idempotency_keys (key_hash) VALUES ($1) ON CONFLICT DO NOTHING RETURNING key_hash', [hmac(cfg.hashSecret, `exp-token|${t.payload}`)]);
    if (used.rows.length) await db.query(`INSERT INTO experiment_starts (experiment_id, condition, source, n, declined) VALUES ($1,$2,$3,0,1)
      ON CONFLICT (experiment_id, condition, day, source) DO UPDATE SET declined = experiment_starts.declined + 1`, [e.id, t.version, source(t.source)]);
    return c.json({ ok: true });
  });

  /** A respondent's screen reports the first time it shows a screen. Counted once per respondent and screen; only the total is kept. */
  app.post('/:slug/progress', async (c) => {
    const body = z.object({ token: z.string().max(300), screen: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,23}(#\d{1,2})?$/), done: z.boolean().optional() }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    if (!(await hit(db, cfg.hashSecret, 'exp-progress', c.get('clientKey'), LIMIT.progress, 60))) return c.json({ error: 'rate_limited' }, 429);
    const e = await bySlug(c.req.param('slug'), ['live']);
    if (!e) return c.json({ ok: true });
    const t = readToken(body.data.token, e);
    if (!t || t.source === 'preview' || !isScreen(e.design as Design, body.data.screen)) return c.json({ ok: true });
    const first = await db.query('INSERT INTO idempotency_keys (key_hash) VALUES ($1) ON CONFLICT DO NOTHING RETURNING key_hash', [hmac(cfg.hashSecret, `exp-screen|${t.payload}|${body.data.screen}`)]);
    if (first.rows.length) await reach(e.id, body.data.screen, e.phase === 'soft');
    // Timed screens (the cases of an inbox task): the server notes when the case was first shown and when it was submitted.
    // A reload changes neither. Only the durations end up in the response; these rows are then deleted.
    const [qid, pos] = body.data.screen.split('#');
    if (pos && normalise(e.design).questions.find((q) => q.id === qid)?.type === 'inbox') {
      const th = stepKey(t.payload);
      await db.query('INSERT INTO experiment_steps (experiment_id, token_hash, screen) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [e.id, th, body.data.screen]);
      if (body.data.done) await db.query('UPDATE experiment_steps SET done_at = COALESCE(done_at, now()) WHERE token_hash = $1 AND screen = $2', [th, body.data.screen]);
    }
    return c.json({ ok: true });
  });

  app.post('/preview/:key/responses', async (c) => {
    const body = submitSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const e = await byPreview(c.req.param('key'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const t = readToken(body.data.token, e);
    if (!t) return c.json({ error: 'invalid_token' }, 400);
    // A preview goes past the screening gates, so every part of the study can be tried.
    const checked = checkAnswers(e.design as Design, t.version, body.data.answers, t.seed, { gates: false });
    if (!checked.ok) return c.json({ error: 'invalid_answers', detail: checked.error }, 400);
    const flags = [...checked.flags, ...(isSpeeder(body.data.meta?.durationSec, e.minutes) ? ['speeder'] : [])];
    return c.json({ ok: true, preview: true, thanks: localise(e, body.data.meta?.language ?? '').thanks_text, flags, stored: checked.answers, language: body.data.meta?.language ?? e.language });
  });

  app.post('/:slug/responses', async (c) => {
    const body = submitSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const blocked = await guard(c, deps, 'exp-submit', LIMIT.submit, 60, body.data.captchaToken);
    if (blocked) return blocked;
    const e = await bySlug(c.req.param('slug'), ['live']);
    if (!e) return c.json((await bySlug(c.req.param('slug'), ['paused'])) ? { error: 'paused' } : { error: 'closed' }, 410);
    const t = readToken(body.data.token, e);
    // A preview token (version chosen by hand, no assignment or quota) never counts as a real response.
    if (!t || t.source === 'preview') return c.json({ error: 'invalid_token' }, 400);
    // Server-side time per timed screen: first shown → submitted, in milliseconds.
    const steps = (await db.query<{ screen: string; ms: number | null }>(`SELECT screen, (extract(epoch FROM (done_at - shown_at)) * 1000)::int AS ms FROM experiment_steps WHERE token_hash = $1`, [stepKey(t.payload)])).rows;
    const timing = Object.fromEntries(steps.filter((x) => x.ms !== null).map((x) => [x.screen, x.ms as number]));
    const checked = checkAnswers(e.design as Design, t.version, body.data.answers, t.seed, { timing });
    if (!checked.ok) return checked.error.startsWith('screened_out') ? c.json({ error: 'screened_out', detail: checked.error }, 409) : c.json({ error: 'invalid_answers', detail: checked.error }, 400);
    const used = await db.query('INSERT INTO idempotency_keys (key_hash) VALUES ($1) ON CONFLICT DO NOTHING RETURNING key_hash', [hmac(cfg.hashSecret, `exp-token|${t.payload}`)]);
    if (!used.rows.length) return c.json({ error: 'already_submitted' }, 409);
    const quality = [...checked.flags, ...(isSpeeder(body.data.meta?.durationSec, e.minutes) ? ['speeder'] : [])];
    // languageSwitches: how often the respondent changed language after first confirming one (possible only before the first answer).
    const meta = { channel: body.data.meta?.channel ?? 'web', durationBucketSec: durationBucket(body.data.meta?.durationSec), ...(body.data.meta?.languageSwitches ? { languageSwitches: body.data.meta.languageSwitches } : {}) };
    const pilot = e.phase === 'soft';
    // The language the respondent answered in: one of those offered, otherwise the study's own. The answers themselves are codes, the same in every language.
    const wanted = body.data.meta?.language, language = isLang(wanted) && offeredLanguages(e).includes(wanted) ? wanted : (isLang(e.language) ? e.language : 'en');
    await db.query(`INSERT INTO experiment_responses (experiment_id, condition, answers, meta, quality, source, code, pilot, protocol_version, language) VALUES ($1,$2,$3::jsonb,$4::jsonb,$5,$6,$7,$8,$9,$10)`,
      [e.id, t.version, JSON.stringify(checked.answers), JSON.stringify(meta), quality, source(t.source), respondentCode(), pilot, e.protocol_version, language]);

    await db.query('DELETE FROM experiment_steps WHERE token_hash = $1', [stepKey(t.payload)]);
    // Target reached: close the study automatically.
    const total = (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM experiment_responses WHERE experiment_id = $1 AND NOT pilot', [e.id])).rows[0]!.n;
    // …unless the study's target is "at least N" (settings.autoClose = false): then only a person closes it.
    if (!pilot && normalise(e.design).settings.autoClose !== false && e.target_n && total >= e.target_n) {
      const closed = await db.query(`UPDATE experiments SET status = 'closed', closed_at = now(), updated_at = now() WHERE id = $1 AND status = 'live' RETURNING id`, [e.id]);
      if (closed.rows.length) await db.query(`INSERT INTO experiment_events (experiment_id, actor, action, note) VALUES ($1, 'system', 'close', $2)`, [e.id, `Target of ${e.target_n} responses reached`]);
    }
    const d = normalise(e.design);
    let others = null;
    if (d.settings.showResults) {
      const rows = (await db.query<any>('SELECT condition, answers FROM experiment_responses WHERE experiment_id = $1 AND pilot = $2', [e.id, pilot])).rows;
      others = othersAnswered(d, rows, OTHERS_MIN);
    }
    return c.json({ ok: true, thanks: localise(e, language).thanks_text, others }, 201);
  });

  app.get('/:slug/protocol', async (c) => {
    const e = await bySlug(c.req.param('slug'), ['live', 'paused', 'closed']);
    if (!e || !e.prereg_hash) return c.json({ error: 'not_found' }, 404);
    const d = normalise(e.design);
    c.header('Cache-Control', 'public, max-age=300');
    // Embargo: while fieldwork runs, a study whose plan would bias respondents shows only that a plan was fixed, and its fingerprint.
    if (d.settings.embargo && e.status !== 'closed') return c.json({ slug: e.slug, title: e.title, summary: e.summary, status: e.status, format: d.format, embargoed: true, scientific_title: null,
      question: null, hypotheses: null, analysis_plan: null, target_n: e.target_n, approved_at: e.approved_at && new Date(e.approved_at).toISOString(), launched_at: e.launched_at && new Date(e.launched_at).toISOString(), closed_at: null,
      fingerprint: e.prereg_hash, versions: [], resultsPublished: false, protocolVersion: e.protocol_version, amendments: [] });
    return c.json({
      slug: e.slug, title: e.title, scientific_title: e.scientific_title || null, summary: e.summary, status: e.status, format: d.format,
      question: e.question, hypotheses: e.hypotheses, analysis_plan: e.analysis_plan, target_n: e.target_n,
      approved_at: e.approved_at && new Date(e.approved_at).toISOString(), launched_at: e.launched_at && new Date(e.launched_at).toISOString(),
      closed_at: e.closed_at && new Date(e.closed_at).toISOString(), fingerprint: e.prereg_hash,
      // What each version showed is revealed only after fieldwork, so it cannot influence respondents.
      versions: e.status === 'closed' ? d.conditions.map((v) => ({ name: v.name, intro: v.intro })) : d.conditions.map((v) => ({ name: v.name })),
      resultsPublished: e.status === 'closed' && e.results_public,
      protocolVersion: e.protocol_version,
      amendments: (await db.query<any>('SELECT version, reason, changed, at FROM experiment_amendments WHERE experiment_id = $1 ORDER BY version', [e.id])).rows.map((a) => ({ version: a.version, reason: a.reason, changed: a.changed, at: new Date(a.at).toISOString() })),
    });
  });

  app.get('/:slug/results', async (c) => {
    const e = await bySlug(c.req.param('slug'), ['closed']);
    if (!e || !e.results_public) return c.json({ error: 'not_found' }, 404);
    const rows = (await db.query<any>('SELECT condition, answers, quality FROM experiment_responses WHERE experiment_id = $1 AND NOT pilot', [e.id])).rows;
    const a = analyse(e.design as Design, rows, { clean: true, k: cfg.registryCellMin, includeText: false });
    c.header('Cache-Control', 'public, max-age=600');
    return c.json({
      slug: e.slug, title: e.title, summary: e.results_summary, format: normalise(e.design).format, fingerprint: e.prereg_hash,
      published_at: e.results_published_at && new Date(e.results_published_at).toISOString(), cellMin: cfg.registryCellMin,
      total: a.total, excluded: a.excluded, versions: a.versions, questions: a.questions.filter((q: any) => !['text', 'longtext'].includes(q.type) && !q.attentionCheck),
    });
  });

  return app;
}
