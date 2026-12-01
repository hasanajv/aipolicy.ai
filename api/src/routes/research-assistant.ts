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
//   POST /answer                {question, datasets?, jurisdictions?} → the AI answering mode (the Ask aipolicy chat):
//                               paying subscribers only (401 signed out, 403 not entitled); 503 while AI is paused or the
//                               task ask_aipolicy is off (it is, by default); cost reserved in the Ask ledger
//
// The page switch (admin): when hidden, every route answers 404 not_available except /meta and a reader's own list and
// deletion of saved sessions. Usage is counted per day and event (ra_usage_daily): never a question, a filter or a reader.
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { Deps, Env } from '../app.js';
import { hit } from '../ratelimit.js';
import { findReader } from '../account/downloads.js';
import { hasEntitlement } from '../account/entitlements.js';
import { forAccount, AiUnavailable, BudgetRefused, DuplicateRequest } from '../ai/llm.js';
import { readAiLimits } from '../ai/limits.js';
import { dictionaryTables, DICTIONARY_DATASETS } from './dictionary.js';
import { SECTORS } from '../modules/intelligence/sectors.js';
import { jurisdictionsInScope } from '../modules/intelligence/countries.js';
import {
  TOPIC_RULES, SECTOR_RULES, catalogue, interpret, results, pageVisible, countUsage, listSessions, getSession, saveSession, deleteSession,
  aiAvailability, answer, AnswerUnavailable, EXPORT_FORMATS, rowsOf, file, MAX_JURISDICTIONS, MAX_SECTORS, MAX_WORDS, MAX_SESSIONS, type ExportFormat, type DictionaryOf,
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
      in_build: IN_BUILD, visible: true, subscription: false, ai_mode: ai,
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

  // ---------------------------------------------------------------- AI answering mode (built, off)
  // The Ask aipolicy chat: paying subscribers only (owner, 30 Nov 2026), checked here on the server and again by the AI
  // gateway, which reserves the cost in the account's US$3 monthly allowance and the revenue-backed allocation
  // (ai/budget.ts). Order: valid question → signed-in reader (401) → entitlement (403) → rate limits per account and
  // per address (429) → AI availability (503) → the gateway's ledger (429 allowance / 503 capacity / 409 duplicate).
  app.post('/answer', async (c) => {
    const b = z.object({ question: z.string().trim().min(8).max(500), datasets: z.array(id).max(12).optional(), jurisdictions: z.array(code).max(MAX_JURISDICTIONS).optional() }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const r = await reader(c);
    if (!r) return c.json({ error: 'unauthorized', subscription_required: true }, 401);
    if (!(await hasEntitlement(db, r.id, 'ask_aipolicy'))) { await countUsage(db, 'answer_refused'); return c.json({ error: 'subscription_required' }, 403); }
    const lim = await readAiLimits(db);
    if (!(await hit(db, deps.cfg.hashSecret, 'research-assistant-answer', c.get('clientKey'), lim.askRequestsPerIpPerHour, 60))) return c.json({ error: 'rate_limited' }, 429);
    if (!(await hit(db, deps.cfg.hashSecret, 'research-assistant-answer-account', `reader:${r.id}`, lim.askRequestsPerUserPerHour, 60))) return c.json({ error: 'rate_limited' }, 429);
    const idem = c.req.header('idempotency-key');
    if (idem != null && !/^[A-Za-z0-9_-]{8,100}$/.test(idem)) return c.json({ error: 'invalid', field: 'idempotency-key' }, 400);
    try {
      const ai = deps.ai ? forAccount(deps.ai, r.id, idem ? `ask:${r.id}:${idem}` : undefined) : deps.ai;
      const a = await answer(db, ai, startPaused, b.data.question, { datasets: b.data.datasets, jurisdictions: b.data.jurisdictions, siteUrl });
      await countUsage(db, 'answer');
      return c.json({ in_build: IN_BUILD, ...a });
    } catch (e) {
      if (e instanceof DuplicateRequest) return c.json({ error: 'duplicate_request' }, 409);
      if (e instanceof BudgetRefused) {
        await countUsage(db, 'answer_refused');
        if (e.code === 'ask_user_allowance' || e.code === 'user_requests' || e.code === 'user_concurrency') return c.json({ error: 'allowance_exhausted', reason: e.code }, 429);
        if (e.code === 'ask_not_entitled' || e.code === 'ask_account_required') return c.json({ error: 'subscription_required' }, 403);
        return c.json({ error: 'ai_unavailable', state: 'limit_reached', reason: e.code, guided: true }, 503);
      }
      if (e instanceof AnswerUnavailable || (e as Error).name === 'AiUnavailable' || e instanceof AiUnavailable) {
        await countUsage(db, 'answer_refused');
        return c.json({ error: 'ai_unavailable', state: e instanceof AnswerUnavailable ? e.state : 'refused', guided: true }, 503);
      }
      throw e;
    }
  });

  return app;
}
