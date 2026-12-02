// "Ask aipolicy" research assistant (in build), mounted at /v1/research-assistant (docs/RESEARCH-ASSISTANT.md).
// CLAUDE.md rule 4: always labelled "in build"; the Ask aipolicy chat (POST /answer) is for paying subscribers only (owner, 30 Nov 2026).
// Published data only; never invents.
//
//   GET  /meta                  in build; whether the page is shown; whether the AI mode could run now (it is off);
//                               the keyword rules; every listed database with what it can and cannot answer
//   POST /plan                  {text, choices?} → the transparent mapping to databases, fields and filters (nothing stored)
//   POST /results               {query, page?} → counts, comparisons (never rankings), matching published records with
//                               citations, field explanations from the dictionaries, confirmed related records
//   POST /export?format=csv|xlsx|json|r   {query} → the matching records as a file (signed-in readers)
//   GET|POST /sessions, GET|DELETE /sessions/:id   a reader's saved research sessions (signed-in readers, their own only)
//   GET  /access                what the page may show: signed in, entitled, AI mode, this month's allowance (cosmetic)
//   POST /answer                {question, history?, datasets?, jurisdictions?} → THE Ask aipolicy chat (Phase 5): paying
//                               subscribers only (401 signed out, 403 subscription_required); deterministic retrieval of
//                               published records, then an evidence-only answer while AI is off (today) or an AI answer
//                               composed from those records, its cost reserved in the Ask ledger. POST /v1/intel/ask is
//                               an alias (askHandler, routes/intel.ts).
//
// The page switch (admin): when hidden, every route answers 404 not_available except /meta and a reader's own list and
// deletion of saved sessions. Usage is counted per day and event (ra_usage_daily): never a question, a filter or a reader.
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { Deps, Env } from '../app.js';
import { hit } from '../ratelimit.js';
import { findReader } from '../account/downloads.js';
import { hasEntitlement } from '../account/entitlements.js';
import { forAccount, forFreeQuestion, AiUnavailable, BudgetRefused, DuplicateRequest } from '../ai/llm.js';
import { readAiLimits } from '../ai/limits.js';
import { readAiControl } from '../ai/control.js';
import { readBudget } from '../ai/budget.js';
import { dictionaryTables, DICTIONARY_DATASETS } from './dictionary.js';
import { SECTORS } from '../modules/intelligence/sectors.js';
import { jurisdictionsInScope } from '../modules/intelligence/countries.js';
import {
  TOPIC_RULES, SECTOR_RULES, catalogue, interpret, results, pageVisible, countUsage, listSessions, getSession, saveSession, deleteSession,
  aiAvailability, answer, AnswerUnavailable, evidenceFor, evidenceAnswer, instructionLike, logRefusal, logRequest, askedToday, allowanceOf, ASK_LIMITS, pseudonym,
  readFreeSettings, freeUsed, freeToday, claimFree, answeredFree, releaseFree,
  type Channel, type Refusal, EXPORT_FORMATS, rowsOf, file, MAX_JURISDICTIONS, MAX_SECTORS, MAX_WORDS, MAX_SESSIONS, type ExportFormat, type DictionaryOf,
} from '../modules/research-assistant/index.js';

export const IN_BUILD = true;
const id = z.string().regex(/^[a-z][a-z0-9-]{1,40}$/);
const code = z.string().trim().toUpperCase().regex(/^([A-Z]{2}|EU|INT)$/);
const year = z.number().int().min(1900).max(2100).nullable().optional();
export const querySchema = z.object({
  datasets: z.array(id).min(1).max(12),
  jurisdictions: z.array(code).max(MAX_JURISDICTIONS).default([]),
  sectors: z.array(z.string().regex(/^[a-z_]{2,40}$/)).max(MAX_SECTORS).default([]),
  from: year, to: year,
  words: z.array(z.string().trim().min(2).max(40)).max(MAX_WORDS).default([]),
}).strict();
const choicesSchema = z.object({ datasets: z.array(id).max(12).optional(), jurisdictions: z.array(code).max(MAX_JURISDICTIONS).optional(),
  sectors: z.array(z.string().regex(/^[a-z_]{2,40}$/)).max(MAX_SECTORS).optional(), from: year, to: year }).strict();

const norm = (q: z.infer<typeof querySchema>) => ({ datasets: [...new Set(q.datasets)], jurisdictions: [...new Set(q.jurisdictions)], sectors: [...new Set(q.sectors)],
  from: q.from ?? null, to: q.to ?? null, words: q.words });

export function researchAssistantRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  const dictionaries = DICTIONARY_DATASETS.map((d) => d.dataset);
  const dictionaryOf: DictionaryOf = async (ds) => (dictionaries.includes(ds) ? dictionaryTables(db, ds) : null);
  const siteUrl = deps.cfg.publicSiteUrl;
  const startPaused = !!deps.cfg.ai.startPaused;
  const body = async (c: Context) => c.req.json().catch(() => null);

  app.use('*', async (c, next) => {
    if (!(await hit(db, deps.cfg.hashSecret, 'research-assistant', c.get('clientKey'), 120, 10))) return c.json({ error: 'rate_limited' }, 429);
    const p = c.req.path.replace(/^.*\/research-assistant/, '');
    const always = p === '/meta' || (p.startsWith('/sessions') && (c.req.method === 'GET' || c.req.method === 'DELETE'));
    if (!always && !(await pageVisible(db))) return c.json({ error: 'not_available' }, 404);
    await next();
  });

  app.get('/meta', async (c) => {
    const visible = await pageVisible(db);
    const ai = await aiAvailability(db, deps.ai, startPaused);
    if (!visible) return c.json({ in_build: IN_BUILD, visible: false, ai_mode: { available: false, state: ai.state } });
    const cat = await catalogue(db, { dictionaries, registryCellMin: deps.cfg.registryCellMin });
    return c.json({
      in_build: IN_BUILD, visible: true, subscription: false, chat: { subscribers_only: true, in_build: IN_BUILD }, ai_mode: ai,
      rules: { themes: TOPIC_RULES, sectors: SECTOR_RULES, method: 'keyword rules over the text (whole words, lower case, accents removed); names of jurisdictions in scope; four-digit years; field and value labels of the data dictionaries' },
      sectors: SECTORS.map((s) => ({ code: s.code, label: s.label, note: s.note ?? null })),
      jurisdictions: (await jurisdictionsInScope(db)).map((j) => ({ code: j.code, name: j.name })),
      ...cat,
    });
  });

  app.post('/plan', async (c) => {
    const b = z.object({ text: z.string().trim().max(1000).default(''), choices: choicesSchema.default({}) }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    if (!b.data.text && !b.data.choices.datasets?.length) return c.json({ error: 'invalid', field: 'text' }, 400);
    const plan = await interpret(db, b.data.text, b.data.choices, { dictionaryOf });
    await countUsage(db, 'plan');
    return c.json({ in_build: IN_BUILD, ...plan });
  });

  app.post('/results', async (c) => {
    const b = z.object({ query: querySchema, page: z.number().int().min(1).max(500).default(1) }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const q = norm(b.data.query);
    const r = await results(db, q, { siteUrl, page: b.data.page, dictionaryOf });
    await countUsage(db, 'results', r.datasets.map((d) => d.dataset));
    return c.json({ in_build: IN_BUILD, ...r });
  });

  // ---------------------------------------------------------------- signed-in readers
  const reader = (c: Context) => findReader(deps, c.req.header('authorization'));

  app.post('/export', async (c) => {
    const format = c.req.query('format') as ExportFormat;
    if (!(EXPORT_FORMATS as readonly string[]).includes(format)) return c.json({ error: 'invalid', field: 'format' }, 400);
    const r = await reader(c);
    if (!r) return c.json({ error: 'unauthorized' }, 401);
    if (!(await hit(db, deps.cfg.hashSecret, 'research-assistant-export', `reader:${r.id}`, 30, 60))) return c.json({ error: 'rate_limited' }, 429);
    const b = z.object({ query: querySchema }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const q = norm(b.data.query);
    const res = await results(db, q, { siteUrl, exportAll: true, related: false });
    const blocks = res.datasets.map((d) => ({ dataset: d.dataset, name: d.name, records: d.records }));
    const rows = rowsOf(blocks);
    const at = new Date().toISOString();
    const licences = res.datasets.filter((d) => d.licence).map((d) => `${d.name}: licence of aipolicy's work ${d.licence!.id}${d.licence!.scope ? ` (${d.licence!.scope})` : ''}.`);
    const readme = [
      'aipolicy: Ask aipolicy (in build). Guided research over published records.',
      `Extracted ${at.slice(0, 16).replace('T', ' ')} UTC from the published records of: ${res.datasets.map((d) => d.name).join('; ')}.`,
      `Query: jurisdictions ${q.jurisdictions.join(', ') || 'all'}; sectors ${q.sectors.join(', ') || 'all'}; years ${q.from ?? '…'}–${q.to ?? '…'}; words ${q.words.join(' ') || 'none'}.`,
      ...licences,
      res.notes.published_only, res.notes.absence, res.notes.not_ranking,
      `At most 5000 records per database. One row per record; "How to cite" gives the recommended citation of each record.`,
    ];
    const f = await file(format, rows, readme, { extracted_at: at, query: q, licences, notes: res.notes, datasets: res.datasets.map((d) => ({ dataset: d.dataset, name: d.name, published: d.published, limits: d.limits, records: d.records })) });
    await countUsage(db, `export_${format}` as const, blocks.map((b) => b.dataset));
    return new Response(f.body as BodyInit, { headers: { 'Content-Type': f.mime, 'Content-Disposition': `attachment; filename="${f.name}"`, 'Cache-Control': 'no-store' } });
  });

  const sessionSchema = z.object({ id: z.string().uuid().optional(), title: z.string().trim().min(1).max(120), statement: z.string().trim().max(1000).nullable().default(null),
    choices: z.object({ query: querySchema.partial().optional(), choices: choicesSchema.optional() }).strict().default({}) }).strict();
  app.get('/sessions', async (c) => {
    const r = await reader(c);
    if (!r) return c.json({ error: 'unauthorized' }, 401);
    return c.json({ items: await listSessions(db, r.id), max: MAX_SESSIONS });
  });
  app.post('/sessions', async (c) => {
    const r = await reader(c);
    if (!r) return c.json({ error: 'unauthorized' }, 401);
    const b = sessionSchema.safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const s = await saveSession(db, r.id, { title: b.data.title, statement: b.data.statement || null, choices: b.data.choices }, b.data.id);
    if (s === undefined) return c.json({ error: 'not_found' }, 404);
    if (s === null) return c.json({ error: 'limit', max: MAX_SESSIONS }, 409);
    if (!b.data.id) await countUsage(db, 'session_saved');
    return c.json(s, b.data.id ? 200 : 201);
  });
  app.get('/sessions/:id', async (c) => {
    const r = await reader(c);
    if (!r) return c.json({ error: 'unauthorized' }, 401);
    const s = await getSession(db, r.id, c.req.param('id'));
    return s ? c.json(s) : c.json({ error: 'not_found' }, 404);
  });
  app.delete('/sessions/:id', async (c) => {
    const r = await reader(c);
    if (!r) return c.json({ error: 'unauthorized' }, 401);
    if (!(await deleteSession(db, r.id, c.req.param('id')))) return c.json({ error: 'not_found' }, 404);
    await countUsage(db, 'session_deleted');
    return c.json({ status: 'deleted' });
  });

  // ---------------------------------------------------------------- the Ask aipolicy chat (paying subscribers only)
  // GET /access: what the page may show (cosmetic; every request is checked again below). Never 401.
  app.get('/access', async (c) => {
    const r = await reader(c);
    const ai = await aiAvailability(db, deps.ai, startPaused);
    if (!r) return c.json({ in_build: IN_BUILD, signed_in: false, entitled: false, ai_mode: ai.state, limits: ASK_LIMITS, free: { per_account: 1 } });
    const entitled = await hasEntitlement(db, r.id, 'ask_aipolicy');
    // The one free question (owner, 2 Dec 2026): whether this account still has it and whether today's cap is reached.
    // history_key: a pseudonym of the account under which the page keeps this reader's conversations on this device
    // (no conversation is stored on the server, docs/RESEARCH-ASSISTANT.md §8a).
    const free = entitled ? null : await (async () => {
      const used = await freeUsed(db, r.id);
      const capReached = !used && (await freeToday(db)) >= (await readFreeSettings(db)).dailyCap;
      return { per_account: 1, used, cap_reached: capReached, available: !used && !capReached && ai.available };
    })();
    return c.json({ in_build: IN_BUILD, signed_in: true, entitled, ai_mode: ai.state, limits: ASK_LIMITS, history_key: pseudonym(deps.cfg.hashSecret, r.id),
      ...(entitled ? { allowance: await allowanceOf(db, r.id, (await readBudget(db)).ask.perUserUsd) } : { free }) });
  });
  app.post('/answer', askHandler(deps, 'research'));

  return app;
}

const askSchema = z.object({
  question: z.string(),
  history: z.array(z.string()).optional(),
  datasets: z.array(id).max(12).optional(),
  jurisdictions: z.array(code).max(MAX_JURISDICTIONS).optional(),
  // The former Hub "Ask" body (POST /v1/intel/ask): mapped onto the same request.
  filters: z.object({ country: z.array(z.string()).max(20).optional(), kind: z.array(z.string()).max(8).optional(), sector: z.string().max(40).optional(),
    since: z.string().max(10).optional(), until: z.string().max(10).optional() }).strict().optional(),
}).strict();

/**
 * THE Ask aipolicy request (docs/RESEARCH-ASSISTANT.md §8), shared by POST /v1/research-assistant/answer and its alias
 * POST /v1/intel/ask. In this order, each step only refuses (every refusal is logged without the question text):
 *   valid body → signed-in reader (401) → paid entitlement (403 subscription_required) → question and conversation
 *   length (400) → instructions aimed at the system (400 refused) → rate limits per account a minute, an hour and a day
 *   and per address an hour, and the admin's daily ceiling for everyone (429) → deterministic retrieval → evidence-only
 *   answer while the AI mode cannot run (AI off: what runs today) → else the AI composition through the gateway, which
 *   reserves the estimate in the Ask ledger (US$3 per account a month, revenue-backed) before the provider is contacted
 *   and settles or releases it after. A used-up allowance answers 429 with a plain message AND the evidence-only answer.
 */
export function askHandler(deps: Deps, channel: Channel) {
  const { db } = deps;
  const siteUrl = deps.cfg.publicSiteUrl;
  const startPaused = !!deps.cfg.ai.startPaused;
  type Refuse = (account: string | null, reason: Refusal, status: 400 | 401 | 403 | 409 | 429 | 503, body: Record<string, unknown>) => Promise<Response>;
  /**
   * The ONE free question of a free account (owner, 2 Dec 2026; modules/research-assistant/free.ts). After the same
   * checks as a subscriber's question: AI must be able to answer (else 503 answers_not_started, the question is NOT
   * used: no evidence-only answer is passed off as the free answer); the daily overall cap (429 free_daily_cap); the
   * claim (one per account, recorded before the AI call); the AI answer charged to the operational ledger (share
   * "manual"). A claim whose answer could not be produced is withdrawn: the reader keeps the free question.
   */
  const freeQuestion = async (c: Context<Env>, account: string, body: z.infer<typeof askSchema>, question: string, history: string[], idem: string | undefined, refuse: Refuse) => {
    const st = await aiAvailability(db, deps.ai, startPaused);
    if (!st.available || !deps.ai) return refuse(account, 'free_ai_off', 503, { error: 'answers_not_started', ai_state: st.state, free_question: 'available' });
    const claim = await claimFree(db, account, channel, (await readFreeSettings(db)).dailyCap);
    if (claim === 'used') return refuse(account, 'free_question_used', 403, { error: 'subscription_required', free_question: 'used' });
    if (claim === 'cap') return refuse(account, 'free_daily_cap', 429, { error: 'free_daily_cap', free_question: 'available',
      message: 'Free questions are used up for today — try again tomorrow, or subscribe.' });
    const f = body.filters;
    const jurisdictions = [...(body.jurisdictions ?? []), ...(f?.country ?? []).map((x) => x.trim().toUpperCase()).filter((x) => /^([A-Z]{2}|EU|INT)$/.test(x))].slice(0, MAX_JURISDICTIONS);
    const input = { question, history, datasets: body.datasets, jurisdictions, siteUrl };
    try {
      const ev = await evidenceFor(db, input);
      const before = await freeSpent(db, account);
      const a = await answer(db, forFreeQuestion(deps.ai, account, idem ? `ask-free:${account}:${idem}` : undefined), startPaused, input, ev);
      const cost = Math.max(0, (await freeSpent(db, account)) - before);
      await answeredFree(db, account, cost);
      await logRequest(db, account, channel, 'ai', a.sources.length, cost, true);
      await countUsage(db, 'answer');
      return c.json({ in_build: IN_BUILD, ...a, free_question: 'answered', ...(channel === 'hub' ? { alias_of: '/v1/research-assistant/answer' } : {}) });
    } catch (e) {
      await releaseFree(db, account);
      if (e instanceof DuplicateRequest) return refuse(account, 'duplicate_request', 409, { error: 'duplicate_request' });
      const reason: Refusal = e instanceof BudgetRefused ? (e.code === 'switched_off' ? 'switched_off' : e.code === 'user_concurrency' || e.code === 'concurrency' ? 'concurrency' : 'ai_unavailable')
        : e instanceof AnswerUnavailable ? 'free_ai_off' : e instanceof AiUnavailable && /no price set/i.test(e.message) ? 'model_price_unconfirmed' : 'ai_unavailable';
      if (e instanceof AnswerUnavailable) return refuse(account, reason, 503, { error: 'answers_not_started', ai_state: e.state, free_question: 'available' });
      return refuse(account, reason, 503, { error: 'unavailable', free_question: 'available' });
    }
  };
  return async (c: Context<Env>) => {
    const refuse = async (account: string | null, reason: Refusal, status: 400 | 401 | 403 | 409 | 429 | 503, body: Record<string, unknown>) => {
      await logRefusal(db, account, channel, reason);
      if (account && reason !== 'not_entitled') await countUsage(db, 'answer_refused');
      return c.json(body, status);
    };
    const b = askSchema.safeParse(await c.req.json().catch(() => null));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const r = await findReader(deps, c.req.header('authorization'));
    if (!r) return refuse(null, 'signed_out', 401, { error: 'unauthorized', subscription_required: true, free_question: 'sign_in' });
    // A free account: its ONE free question (owner, 2 Dec 2026), else the paywall (403 subscription_required).
    const entitled = await hasEntitlement(db, r.id, 'ask_aipolicy');
    if (!entitled && (await freeUsed(db, r.id))) return refuse(r.id, 'free_question_used', 403, { error: 'subscription_required', free_question: 'used' });
    const question = b.data.question.trim();
    const history = (b.data.history ?? []).map((h) => h.trim()).filter(Boolean);
    if (question.length < ASK_LIMITS.questionMinChars) return c.json({ error: 'invalid', field: 'question' }, 400);
    if (question.length > ASK_LIMITS.questionMaxChars || history.some((h) => h.length > ASK_LIMITS.turnMaxChars))
      return refuse(r.id, 'question_too_long', 400, { error: 'question_too_long', max: ASK_LIMITS.questionMaxChars });
    if (history.length >= ASK_LIMITS.maxTurns) return refuse(r.id, 'conversation_too_long', 400, { error: 'conversation_too_long', max_turns: ASK_LIMITS.maxTurns });
    if ([question, ...history].some(instructionLike)) return refuse(r.id, 'instruction_like', 400, { error: 'refused', reason: 'instruction_like' });
    const lim = await readAiLimits(db);
    const key = `reader:${r.id}`;
    if (!(await hit(db, deps.cfg.hashSecret, 'ask-minute', key, ASK_LIMITS.perMinute, 1))) return refuse(r.id, 'rate_limited_minute', 429, { error: 'rate_limited', window: 'minute' });
    if (!(await hit(db, deps.cfg.hashSecret, 'research-assistant-answer-account', key, lim.askRequestsPerUserPerHour, 60))) return refuse(r.id, 'rate_limited_hour', 429, { error: 'rate_limited', window: 'hour' });
    if (!(await hit(db, deps.cfg.hashSecret, 'ask-day', key, lim.askRequestsPerUserPerDay, 1440))) return refuse(r.id, 'rate_limited_day', 429, { error: 'rate_limited', window: 'day' });
    if (!(await hit(db, deps.cfg.hashSecret, 'research-assistant-answer', c.get('clientKey'), lim.askRequestsPerIpPerHour, 60))) return refuse(r.id, 'rate_limited_address', 429, { error: 'rate_limited', window: 'hour' });
    const ceiling = (await readAiControl(db, startPaused)).askPerDay ?? Number(process.env.INTEL_ASK_DAILY_MAX ?? 300);
    if ((await askedToday(db)) >= ceiling) return refuse(r.id, 'daily_ceiling', 429, { error: 'rate_limited', window: 'platform_day' });
    const idem = c.req.header('idempotency-key');
    if (idem != null && !/^[A-Za-z0-9_-]{8,100}$/.test(idem)) return c.json({ error: 'invalid', field: 'idempotency-key' }, 400);
    if (!entitled) return freeQuestion(c, r.id, b.data, question, history, idem, refuse);

    const f = b.data.filters;
    const jurisdictions = [...(b.data.jurisdictions ?? []), ...(f?.country ?? []).map((x) => x.trim().toUpperCase()).filter((x) => /^([A-Z]{2}|EU|INT)$/.test(x))].slice(0, MAX_JURISDICTIONS);
    const input = { question, history, datasets: b.data.datasets, jurisdictions, siteUrl };
    const ev = await evidenceFor(db, input);
    const out = (body: Record<string, unknown>, status: 200 | 429 = 200) => c.json({ in_build: IN_BUILD, ...body, ...(channel === 'hub' ? { alias_of: '/v1/research-assistant/answer' } : {}) }, status);
    const evidenceOnly = async (state: Parameters<typeof evidenceAnswer>[1]) => {
      await logRequest(db, r.id, channel, 'evidence_only', ev.records.length);
      await countUsage(db, 'answer');
      return evidenceAnswer(ev, state);
    };
    const st = await aiAvailability(db, deps.ai, startPaused);
    if (!st.available || !deps.ai) return out(await evidenceOnly(st.state));
    try {
      const ai = forAccount(deps.ai, r.id, idem ? `ask:${r.id}:${idem}` : undefined);
      const before = await ledgerSpent(db, r.id);
      const a = await answer(db, ai, startPaused, input, ev);
      await logRequest(db, r.id, channel, 'ai', a.sources.length, Math.max(0, (await ledgerSpent(db, r.id)) - before));
      await countUsage(db, 'answer');
      return out(a);
    } catch (e) {
      if (e instanceof DuplicateRequest) return refuse(r.id, 'duplicate_request', 409, { error: 'duplicate_request' });
      if (e instanceof BudgetRefused) {
        if (e.code === 'ask_user_allowance') {
          await logRefusal(db, r.id, channel, 'allowance_exhausted');
          return out({ error: 'allowance_exhausted', message: 'You have used this month\'s Ask aipolicy allowance. It renews on the first day of next month (UTC). The published records that match your question are listed below, without an AI answer.',
            ...(await evidenceOnly('allowance_exhausted')) }, 429);
        }
        if (e.code === 'ask_not_entitled' || e.code === 'ask_account_required') return refuse(r.id, 'not_entitled', 403, { error: 'subscription_required' });
        const reason: Refusal = e.code === 'ask_revenue_allocation' ? 'revenue_allocation' : e.code === 'switched_off' ? 'switched_off'
          : e.code === 'user_requests' ? 'rate_limited_day' : e.code === 'user_concurrency' || e.code === 'concurrency' ? 'concurrency' : 'ai_unavailable';
        await logRefusal(db, r.id, channel, reason);
        return out(await evidenceOnly('limit_reached'));
      }
      if (e instanceof AnswerUnavailable) return out(await evidenceOnly(e.state));
      if (e instanceof AiUnavailable) {
        // e.g. the model's price is not confirmed in the catalogue: the reason is logged for the Cost Control Centre.
        await logRefusal(db, r.id, channel, /no price set/i.test(e.message) ? 'model_price_unconfirmed' : 'ai_unavailable');
        return out(await evidenceOnly('refused'));
      }
      // The provider failed (the gateway has already released the reservation and recorded the failure).
      await logRefusal(db, r.id, channel, 'ai_unavailable');
      return out(await evidenceOnly('failed'));
    }
  };
}

/** What the AI gateway has charged to free questions (operational ledger, workflow 'ask_free') — before/after one answer. */
async function freeSpent(db: Deps['db'], account: string) {
  const row = (await db.query<{ s: number }>(`SELECT coalesce(sum(coalesce(actual_usd, reserved_usd)), 0)::float AS s FROM ai_ledger_entries WHERE ledger = 'operational' AND workflow = 'ask_free' AND account_id = $1`, [account])).rows[0];
  return Number(row?.s ?? 0);
}

async function ledgerSpent(db: Deps['db'], account: string) {
  const row = (await db.query<{ s: number }>(`SELECT spent_usd::float AS s FROM ai_budget_counters WHERE ledger = 'ask' AND period = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM') AND scope = $1`, [`account:${account}`])).rows[0];
  return Number(row?.s ?? 0);
}
