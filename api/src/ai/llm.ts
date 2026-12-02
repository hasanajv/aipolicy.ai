// THE CENTRAL AI GATEWAY (brief Part VI 6.6; docs/COST-CONTROLS.md §1). One entry point for every AI task:
// ai.json({ task, prompt, input, schema }), plus ai.raw (research benchmarks), ai.embed and ai.image.
//
// This file is the ONLY module of the code base that imports a provider SDK (@anthropic-ai/sdk, openai) or holds a
// provider key: test/ai-gateway.test.ts fails the build if any other module does, or if the site or the admin panel
// contains a provider address or SDK. No frontend component calls a provider; no agent has its own credentials.
//
// Before every provider request, in this order (each step can only refuse):
//   1. the server switch (AI_ENABLED) and the owner's pause (ai/control.ts): AI stays off until the owner switches it on;
//   2. the AI task registry row (ai/tasks.ts): switched off, the task's own daily/monthly/call limits, its model;
//   3. the model catalogue (ai/catalogue.ts): a model that is missing, unpriced, unavailable or disabled is refused;
//   4. the token and request limits (ai/limits.ts): input tokens, output tokens, document size and count, batch size;
//   5. the daily and monthly ceilings of the master control (operational spending only);
//   6. the cost ledger (ai/budget.ts): the estimated cost is RESERVED atomically in the operational ledger (US$40 a
//      month, thresholds 50/70/85/95/100 %, safety margin) or the Ask aipolicy ledger (entitled account, US$3 a month,
//      revenue-backed allocation), with the concurrency limits and an optional idempotency key.
// After the request (success, failure or timeout) the actual cost from the provider's usage is reconciled and the
// unused reservation released; every attempt is written to ai_runs (task, provider, model, tokens, time, outcome, cost,
// ledger) — never the prompt or the output text.
//
// Providers in AI_PROVIDER_ORDER (default "anthropic,openai": Claude is the primary provider, owner 30 Nov 2026). The
// first one answers; the model is routed per task (json(): a model assigned to the task, else routine → claude-haiku-5-5,
// complex → claude-sonnet-5-5, Opus only by explicit assignment; for OpenAI the task's or caller's model). There is no
// automatic escalation (brief 6.5): after a failure only the fallback model an administrator assigned to that model in
// the catalogue is tried, and only if it is not more expensive; otherwise the failure is recorded (ai_runs, the ledger
// entry, the Cost Control Centre's failures to review) and the request stops. Retries are bounded (ai.limits
// maxRetries), same model, made by the gateway inside the reservation (the SDKs' own retries are off), so every attempt
// that may have been billed is recorded; a timed-out attempt is charged at its estimate and flagged (cost_estimated).
//
// The schema is enforced three times: by the provider (structured output), by zod on our side, and afterwards by the
// grounding checks of each pipeline. Keys come from the environment only.
import crypto from 'node:crypto';
import { readAiControl, aiSpentToday, aiSpentThisMonth } from './control.js';
import { readAiTasks, taskFor, taskRefusal, type AiTask } from './tasks.js';
import { readCatalogue, pricesOf, type Prices, type ModelRow } from './catalogue.js';
import { readAiLimits, estimateTokens, type AiLimits } from './limits.js';
import { reserve, settle, routeOf, type Reservation, type Route } from './budget.js';
import { AiUnavailable, BudgetRefused, LimitExceeded } from './errors.js';
import { modeBRefusal, openWindow, drawFromHold, returnToHold, tagEntry, HOLD_WORKFLOWS, type CycleWindow } from '../modules/automation/window.js';
import fs from 'node:fs';
import { z } from 'zod';
import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import type { AiConfig } from '../config.js';
import type { Db } from '../db.js';

export { AiUnavailable, BudgetRefused, DuplicateRequest, LimitExceeded } from './errors.js';
export type { Prices } from './catalogue.js';

export interface Prompt { name: string; text: string; version: string }
/** Prompts live in api/prompts/*.md; the version is a hash of the text, stored with every output. */
export function loadPrompt(name: string): Prompt {
  const text = fs.readFileSync(new URL(`../../prompts/${name}.md`, import.meta.url), 'utf8');
  return { name, text, version: crypto.createHash('sha256').update(text).digest('hex').slice(0, 12) };
}

/** Who and what a request is for: the cost ledger uses it (Ask aipolicy needs the authenticated account). */
export interface Metering {
  /** The authenticated reader account (Ask aipolicy): its allowance and entitlement are checked on the server. */
  account?: string | null;
  /** The same key twice: the second request is refused and neither run nor billed again. */
  idempotencyKey?: string;
  /** Ask aipolicy's one free question of a free account (owner, 2 Dec 2026): charged to the OPERATIONAL ledger, share
   *  "manual" (workflow 'ask_free'), never to the revenue-backed Ask ledger of paying accounts. */
  free?: boolean;
}
export interface AiRequest<T> extends Metering {
  task: string;                 // e.g. "news.draft" — for the usage log
  prompt: Prompt;               // system instructions
  input: unknown;               // serialised as JSON for the model
  schema: z.ZodType<T>;
  maxTokens?: number;
  effort?: 'low' | 'medium' | 'high';
  /** OpenAI model for this request (e.g. a cheap model for classification). Defaults to OPENAI_MODEL. */
  model?: string;
  /** What the call was for (a story id, an edition id): kept in ai_runs so costs add up per article. */
  ref?: string;
  timeoutMs?: number;
  temperature?: number;
  /** Restrict which providers may answer (cost control: e.g. no fallback to a more expensive provider). */
  providers?: ('openai' | 'anthropic')[];
  /** Sizes (characters) of the documents in the input, checked against the document limits. */
  documents?: number[];
  /** Records processed in one batch, checked against the batch limit. */
  records?: number;
}
export interface AiResult<T> { data: T; provider: string; model: string; promptVersion: string; usage?: { input: number; output: number; cached: number; costUsd: number | null; ms: number } }
export interface RawRequest extends Metering { task: string; provider: 'openai' | 'anthropic' | 'fake'; model: string; system: string; user: string; temperature: number; maxTokens?: number; ref?: string }
export interface RawResult { text: string; provider: string; model: string; temperatureApplied: boolean; usage: { input: number; output: number; costUsd: number | null; ms: number } }
export interface Ai {
  json<T>(req: AiRequest<T>): Promise<AiResult<T>>;
  status(): { enabled: boolean; providers: { name: string; model: string | null; configured: boolean }[] };
  /** One plain call to ONE named provider and model with the exact system and user text given: no structured output, no
   *  rewriting, no fallback to another provider or model. For research benchmarks, where what was asked and what came
   *  back must be recorded as they are. `temperatureApplied` is false where the model family does not accept a temperature. */
  raw?(req: RawRequest): Promise<RawResult>;
  /** An illustration for a news story (OpenAI image model). Absent when no image provider is configured. */
  image?(req: { task: string; prompt: string } & Metering): Promise<{ data: Buffer; mime: string; model: string }>;
  /** Text embeddings for semantic search (OpenAI embeddings model). Absent when none is configured. */
  embed?(req: { task: string; texts: string[] } & Metering): Promise<{ vectors: number[][]; model: string }>;
}

/** JSON schema the providers accept: drop keywords that strict structured-output modes reject. zod re-checks them. */
export function providerSchema(schema: z.ZodType): Record<string, unknown> {
  const drop = new Set(['$schema', 'minLength', 'maxLength', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'pattern', 'format', 'minItems', 'maxItems', 'default']);
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') {
      const o: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v)) if (!drop.has(k)) o[k] = walk(x);
      if (o.type === 'object') { o.additionalProperties = false; if (o.properties && !o.required) o.required = Object.keys(o.properties as object); }
      return o;
    }
    return v;
  };
  return walk(z.toJSONSchema(schema, { io: 'output' })) as Record<string, unknown>;
}

interface CallOpts { timeout: number }
type Attempt = (req: AiRequest<unknown>, model: string, schema: Record<string, unknown>, user: string, o: CallOpts) => Promise<{ text: string; model: string; inTok: number; outTok: number; cached?: number }>;

/**
 * Official list prices of the configured models that the table seeded in migration 021 (August 2025) lacks, as read on
 * 18 Nov 2026 from OpenAI's pricing page (reports/AI-COST-ESTIMATE-2026-11.md, section 5), US$ per million tokens.
 * Added to the model catalogue at start-up where the model is not listed yet (ensureAiPrices); a price an administrator
 * set is never changed. The catalogue records the date each price was last checked.
 */
export const LIST_PRICES_2026_11_18: Prices = {
  'gpt-6-luna': { input: 0.10, cached: 0.01, output: 0.50 },
  'gpt-image-2': { input: 5.00, cached: 1.25, output: 30.00, per_image: 0.042 },
};
export async function ensureAiPrices(db: Db) {
  for (const [model, p] of Object.entries(LIST_PRICES_2026_11_18))
    await db.query(`INSERT INTO ai_models (model, provider, input_usd_per_mtok, output_usd_per_mtok, cached_usd_per_mtok, per_image_usd, capabilities, price_checked_on, note, updated_by, price_confirmed)
      VALUES ($1, 'openai', $2, $3, $4, $5, $6::text[], DATE '2026-11-18', 'OpenAI list price read from the provider''s price page on 18 Nov 2026', 'system', true) ON CONFLICT (model) DO NOTHING`,
      [model, p.input, p.output, p.cached ?? null, p.per_image ?? null, p.per_image != null ? ['image'] : ['text', 'json']]);
}
/** The refusal for a model whose cost could not be counted. */
export const unpriced = (model: string) => new AiUnavailable(`no price set for model ${model}: add its price in the model catalogue (Cost Control Centre) before use; unavailable or disabled models are refused too`);
export function priceOf(prices: Prices, model: string | null | undefined) {
  if (!model) return null;
  if (prices[model]) return prices[model]!;
  const m = model.match(/^(.*)-\d{4}-\d{2}-\d{2}$/);
  return m && prices[m[1]!] ? prices[m[1]!]! : null;
}
export function costOf(prices: Prices, model: string | null | undefined, inTok: number, outTok: number, cached = 0) {
  const p = priceOf(prices, model);
  if (!p) return null;
  const fresh = Math.max(0, inTok - cached);
  return (fresh * p.input + cached * (p.cached ?? p.input) + outTok * p.output) / 1e6;
}
/** Price of a model per million input plus output tokens: the measure of "more expensive" (no escalation). */
const unit = (prices: Prices, model: string | null | undefined) => { const p = priceOf(prices, model); return p ? p.input + p.output : Infinity; };
const REASONING = /^(gpt-5|gpt-6|o\d)/;
/** Extra output tokens a reasoning model may use for thinking in a raw call (on top of the caller's limit for the answer). */
export const RAW_REASONING_HEADROOM = 4000;
function trimAt(obj: any, path: (string | number)[], max: number) {
  if (!path.length || !Number.isFinite(max)) return;
  const parent = path.slice(0, -1).reduce((o, k) => (o == null ? o : o[k]), obj);
  const k = path[path.length - 1]!;
  if (parent == null) return;
  const v = parent[k];
  if (typeof v === 'string') { const cut = v.slice(0, Math.max(1, max - 1)); const sp = cut.lastIndexOf(' '); parent[k] = `${(sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,;:–-]+$/, '')}…`; }
  else if (Array.isArray(v)) parent[k] = v.slice(0, max);
}

interface Gate { task: AiTask | null; route: Route; limits: AiLimits; prices: Prices; catalogue: ModelRow[]; routing: Routing;
  /** The monthly cycle whose AI window is open (Phase 4): a mode-B request draws from its hold and is attributed to it. */
  cycle: CycleWindow | null }
/** Model routing for the Anthropic provider (settings 'ai.routing', migration 280; owner, 30 Nov 2026): routine tasks →
 *  the cheapest current Claude model, tasks marked complex → the mid model. Opus only by explicit assignment to a task. */
export interface Routing { routine: string; complex: string }
export const DEFAULT_ROUTING: Routing = { routine: 'claude-haiku-5-5', complex: 'claude-sonnet-5-5' };
/** One provider attempt's outcome. `ok: false` with tokens = the call was made and paid for, but the answer is unusable. */
interface Outcome { ok: boolean; model: string; inTok: number; outTok: number; cached?: number; fixedCost?: number | null; error?: string }

const isTimeout = (e: unknown) => e instanceof OpenAI.APIConnectionTimeoutError || e instanceof Anthropic.APIConnectionTimeoutError || /timed? ?out|timeout/i.test(String((e as Error)?.message ?? ''));
/** Errors worth one more try of the SAME model: timeouts, lost connections, rate limits and server errors. */
const retryable = (e: unknown) => isTimeout(e) || e instanceof OpenAI.APIConnectionError || e instanceof Anthropic.APIConnectionError
  || ((e instanceof OpenAI.APIError || e instanceof Anthropic.APIError) && (e.status === 429 || (e.status ?? 0) >= 500));
const errText = (e: unknown) => (e instanceof Anthropic.APIError || e instanceof OpenAI.APIError ? `${e.constructor.name} ${e.status ?? ''}`.trim() : String((e as Error)?.message ?? e).slice(0, 200));

export function createAi(cfg: AiConfig, db: Db): Ai {
  // Provider SDK clients. maxRetries is 0 on every call: retries are made by the gateway itself (metered below), inside
  // the reservation, so that every attempt that may have been billed is recorded.
  const openaiClient = cfg.openai.apiKey ? new OpenAI({ apiKey: cfg.openai.apiKey, baseURL: cfg.openai.baseUrl }) : null;
  const anthropicClient = cfg.anthropic.apiKey ? new Anthropic({ apiKey: cfg.anthropic.apiKey, baseURL: cfg.anthropic.baseUrl }) : null;
  const providers: { name: 'openai' | 'anthropic'; model: string | null; configured: boolean; run?: Attempt }[] = [];
  for (const name of cfg.order) {
    if (name === 'openai') {
      const ok = !!(openaiClient && cfg.openai.model);
      providers.push({ name, model: cfg.openai.model ?? null, configured: ok, run: ok ? async (req, model, schema, user, o) => {
        const res = await openaiClient!.responses.create({
          model, instructions: req.prompt.text, input: user, max_output_tokens: req.maxTokens ?? 8000,
          ...(REASONING.test(model) ? { reasoning: { effort: req.effort ?? 'medium' } } : req.temperature != null ? { temperature: req.temperature } : {}),
          text: { format: { type: 'json_schema', name: req.task.replace(/[^a-zA-Z0-9_-]/g, '_'), schema, strict: true } },
        }, { timeout: o.timeout, maxRetries: 0 });
        if (res.status === 'incomplete') throw new Error(`incomplete: ${res.incomplete_details?.reason ?? 'unknown'}`);
        return { text: res.output_text, model: res.model, inTok: res.usage?.input_tokens ?? 0, outTok: res.usage?.output_tokens ?? 0, cached: res.usage?.input_tokens_details?.cached_tokens ?? 0 };
      } : undefined });
    }
    if (name === 'anthropic') {
      const ok = !!anthropicClient;
      providers.push({ name, model: cfg.anthropic.model, configured: ok, run: ok ? async (req, model, schema, user, o) => {
        // No server-side model fallback and a moderate default effort: the model asked for is the model that answers
        // (no automatic switch to another, possibly dearer, model).
        const res = await anthropicClient!.beta.messages.create({
          model, max_tokens: req.maxTokens ?? 8000,
          system: req.prompt.text,
          messages: [{ role: 'user', content: user }],
          output_config: { effort: req.effort ?? 'medium', format: { type: 'json_schema', schema } },
        }, { timeout: o.timeout, maxRetries: 0 });
        if (res.stop_reason === 'refusal') throw new Error(`refused${res.stop_details?.category ? ` (${res.stop_details.category})` : ''}`);
        if (res.stop_reason === 'max_tokens') throw new Error('output cut off at max_tokens');
        const text = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
        return { text, model: res.model, inTok: res.usage.input_tokens, outTok: res.usage.output_tokens };
      } : undefined });
    }
  }

  // The catalogue, read at most once a minute per client (an administrator's change applies within a minute).
  let catCache: { at: number; rows: ModelRow[]; prices: Prices; routing: Routing } | null = null;
  const catalogue = async () => {
    if (catCache && Date.now() - catCache.at < 60_000) return catCache;
    const rows = await readCatalogue(db);
    const r = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'ai.routing'`).catch(() => ({ rows: [] as { value: any }[] }))).rows[0]?.value ?? {};
    const routing: Routing = { routine: typeof r.routine === 'string' ? r.routine : DEFAULT_ROUTING.routine, complex: typeof r.complex === 'string' ? r.complex : DEFAULT_ROUTING.complex };
    catCache = { at: Date.now(), rows, prices: pricesOf(rows, true), routing };
    return catCache;
  };
  const prices = async (): Promise<Prices> => (await catalogue()).prices;
  /** One row of ai_runs per attempt. `estimated`: a timed-out attempt recorded with estimated tokens (it may be billed). */
  const log = async (task: string, provider: string, model: string | null, o: { ok: boolean; error: string | null; inTok: number; outTok: number; ms: number; version: string; ref?: string;
    cached?: number; fixedCost?: number | null; estimated?: boolean }, res: Reservation) => {
    const cost = o.fixedCost ?? costOf(await prices(), model, o.inTok, o.outTok, o.cached ?? 0);
    await db.query(`INSERT INTO ai_runs (task, provider, model, ok, error, input_tokens, output_tokens, ms, prompt_version, ref, cached_tokens, cost_usd, ledger, account_id, ledger_entry_id, cost_estimated)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
      [task, provider, model, o.ok, o.error, o.inTok, o.outTok, o.ms, o.version, o.ref ?? null, o.cached ?? 0, cost, res.ledger, res.account, res.id, !!o.estimated]).catch(() => {});
    return cost;
  };

  // Steps 1–5 of the header (no provider has been contacted when any of them refuses).
  const gate = async (models: (string | null | undefined)[] = [], task?: string, account?: string | null, free = false): Promise<Gate> => {
    if (!cfg.enabled) throw new AiUnavailable('AI is switched off (AI_ENABLED=0)');
    const control = await readAiControl(db, !!cfg.startPaused);
    if (control.paused) throw new AiUnavailable('AI is paused in the admin panel (Settings, AI & automation); no AI call was made');
    const cat = await catalogue();
    for (const m of models) if (m && !priceOf(cat.prices, m)) throw unpriced(m);
    const t = task ? taskFor(await readAiTasks(db), task) : null;
    const base = routeOf(task ?? 'unknown', t);
    // A request made for an authenticated account (forAccount: Ask aipolicy) is always charged to the Ask ledger, whatever
    // task it serves (e.g. the search embedding behind an answer): reader-triggered AI never touches the operational budget.
    // A free question (forFreeQuestion) is the exception: it is charged to the operational ledger, share "manual", as
    // nonessential work (modules/research-assistant/free.ts; owner, 2 Dec 2026), whatever ledger the task row names.
    const route: Route = free ? { ...base, ledger: 'operational', workflow: 'ask_free', agent: base.agent ?? 'research_assistant', essential: false, essentialAuthorised: false }
      : account && base.ledger === 'operational' ? { ...base, ledger: 'ask', workflow: 'ask_aipolicy', agent: base.agent ?? 'research_assistant' } : base;
    if (route.ledger === 'operational') {
      if (control.dailyUsd != null && (await aiSpentToday(db)) >= control.dailyUsd) throw new AiUnavailable(`The daily AI limit of $${control.dailyUsd} is reached; AI resumes tomorrow (UTC)`);
      if (control.monthlyUsd != null && (await aiSpentThisMonth(db)) >= control.monthlyUsd) throw new AiUnavailable(`The monthly AI limit of $${control.monthlyUsd} is reached; AI resumes next month (UTC)`);
    }
    const refusal = await taskRefusal(db, t);
    if (refusal) throw new AiUnavailable(refusal);
    // aipolicy 2.0 Phase 4 (docs/AUTOMATION.md §1): a mode-B task (monthly cycle) runs only while a cycle has its AI
    // window open; between cycles it is refused here, before any provider is contacted. Reader-triggered requests
    // (Ask ledger, mode C) are not concerned.
    const modeB = route.ledger === 'operational' ? await modeBRefusal(db, t) : null;
    if (modeB) throw new AiUnavailable(modeB);
    const cycle = route.ledger === 'operational' && t?.mode === 'B' ? await openWindow(db) : null;
    return { task: t, route, limits: await readAiLimits(db), prices: cat.prices, catalogue: cat.rows, routing: cat.routing, cycle };
  };
  const checkInput = (g: Gate, inTok: number, documents?: number[], records?: number) => {
    const l = g.limits;
    if (inTok > l.maxInputTokens) throw new LimitExceeded('maxInputTokens', `The request has about ${inTok} input tokens; the limit is ${l.maxInputTokens} (Cost Control Centre, limits); no AI call was made`);
    if (documents && documents.length > l.maxDocumentsPerRequest) throw new LimitExceeded('maxDocumentsPerRequest', `${documents.length} documents in one request; the limit is ${l.maxDocumentsPerRequest}; no AI call was made`);
    if (documents?.some((d) => d > l.maxDocumentChars)) throw new LimitExceeded('maxDocumentChars', `A document is larger than ${l.maxDocumentChars} characters; no AI call was made`);
    if (records != null && records > l.maxRecordsPerBatch) throw new LimitExceeded('maxRecordsPerBatch', `${records} records in one batch; the limit is ${l.maxRecordsPerBatch}; no AI call was made`);
  };
  const callOpts = (g: Gate, timeoutMs?: number): CallOpts => ({ timeout: Math.min(timeoutMs ?? g.limits.maxExecutionMs, g.limits.maxExecutionMs) });

  /**
   * One metered request: ONE reservation covering the first attempt and the bounded retries (ai.limits maxRetries, the
   * same model only), every attempt written to ai_runs, then ONE settlement with the actual cost of all attempts (the
   * unused part released). A timed-out attempt is charged at its estimate (input estimate + the output limit), flagged.
   */
  async function metered<T>(g: Gate, m: Metering & { ref?: string }, a: { task: string; provider: string; model: string; version: string; inTok: number; outMax: number; perAttemptUsd: number; keySuffix?: string },
    call: (o: CallOpts) => Promise<{ value?: T; out: Outcome }>, timeoutMs?: number): Promise<{ value?: T; out: Outcome; cost: number | null }> {
    const tries = 1 + g.limits.maxRetries;
    const estimateUsd = Math.max(0.000001, Math.round(a.perAttemptUsd * tries * 1e6) / 1e6);
    // Inside the monthly cycle the request's estimate moves out of the cycle's ONE reservation (the hold) first: the
    // counters do not change, the hold shrinks, and an exhausted hold refuses the request (modules/automation/window.ts).
    const hold = g.cycle?.hold_entry_id && HOLD_WORKFLOWS.has(g.route.workflow ?? '') ? g.cycle.hold_entry_id : null;
    if (hold) {
      const d = await drawFromHold(db, hold, estimateUsd);
      if (!d.ok) throw new BudgetRefused('cycle_hold', `The monthly cycle's AI reservation has $${d.left.toFixed(2)} left, not enough for this request (about $${estimateUsd.toFixed(2)}); no AI call was made`);
    }
    let res: Reservation;
    try {
      res = await reserve(db, { route: g.route, provider: a.provider, model: a.model, estimateUsd, account: m.account,
        idempotencyKey: m.idempotencyKey ? `${m.idempotencyKey}${a.keySuffix ?? ''}` : null, ref: m.ref ?? null, limits: g.limits, startPaused: !!cfg.startPaused });
    } catch (e) { if (hold) await returnToHold(db, hold, estimateUsd); throw e; }
    if (g.cycle) await tagEntry(db, res.id, g.cycle);
    let total = 0, tokIn = 0, tokOut = 0, lastError: string | null = null;
    try {
      for (let i = 1; ; i++) {
        const t0 = Date.now();
        try {
          const r = await call(callOpts(g, timeoutMs));
          const cost = await log(a.task, a.provider, r.out.model, { ok: r.out.ok, error: r.out.error ?? null, inTok: r.out.inTok, outTok: r.out.outTok, ms: Date.now() - t0, version: a.version, ref: m.ref,
            cached: r.out.cached, fixedCost: r.out.fixedCost ?? null }, res);
          total += cost ?? 0; tokIn += r.out.inTok; tokOut += r.out.outTok; lastError = r.out.ok ? null : r.out.error ?? 'failed';
          return { ...r, cost };
        } catch (e) {
          const timeout = isTimeout(e), again = i < tries && retryable(e);
          lastError = errText(e) + (again ? ' (retried, same model)' : '');
          const cost = await log(a.task, a.provider, a.model, { ok: false, error: lastError, inTok: timeout ? a.inTok : 0, outTok: timeout ? a.outMax : 0, ms: Date.now() - t0, version: a.version, ref: m.ref, estimated: timeout }, res);
          total += cost ?? 0;
          if (again) continue;
          throw e;
        }
      }
    } finally {
      await settle(db, res, total, { inTok: tokIn, outTok: tokOut, error: lastError });
    }
  }

  const embedClient = openaiClient && cfg.openai.embedModel ? openaiClient : null;
  const imageClient = openaiClient && cfg.openai.imageModel ? openaiClient : null;

  return {
    status: () => ({ enabled: cfg.enabled, providers: providers.map(({ name, model, configured }) => ({ name, model, configured })) }),
    embed: embedClient ? async (req) => {
      const model = cfg.openai.embedModel!;
      const g = await gate([model], req.task, req.account, !!req.free);
      const inTok = estimateTokens(...req.texts);
      checkInput(g, inTok, req.texts.map((t) => t.length), req.texts.length);
      const r = await metered<number[][]>(g, req, { task: req.task, provider: 'openai', model, version: 'embed', inTok, outMax: 0, perAttemptUsd: costOf(g.prices, model, inTok, 0) ?? 0 }, async (o) => {
        const out = await embedClient.embeddings.create({ model, input: req.texts, dimensions: 1536 }, { timeout: o.timeout, maxRetries: 0 });
        return { value: out.data.map((d) => d.embedding), out: { ok: true, model, inTok: out.usage?.prompt_tokens ?? 0, outTok: 0 } };
      });
      return { vectors: r.value!, model };
    } : undefined,
    image: imageClient ? async (req) => {
      const model = cfg.openai.imageModel!;
      const g = await gate([model], req.task, req.account, !!req.free);
      const inTok = estimateTokens(req.prompt);
      checkInput(g, inTok);
      const p = priceOf(g.prices, model);
      // Reserve the larger of 1.5 × the price per image and a token estimate (an image is about 1,500 output tokens).
      const est = Math.max((p?.per_image ?? 0) * 1.5, costOf(g.prices, model, inTok, 2_000) ?? 0);
      const r = await metered<Buffer>(g, req, { task: req.task, provider: 'openai', model, version: 'image', inTok, outMax: 2_000, perAttemptUsd: est }, async (o) => {
        const out = await imageClient.images.generate({ model, prompt: req.prompt, size: '1536x1024', quality: 'medium', output_format: 'webp', output_compression: 80, n: 1 }, { timeout: o.timeout, maxRetries: 0 });
        const b64 = out.data?.[0]?.b64_json;
        if (!b64) throw new Error('no image returned');
        const outTok = out.usage?.output_tokens ?? 0;
        // No token counts in the answer: the image is still counted, at the price per image.
        return { value: Buffer.from(b64, 'base64'), out: { ok: true, model, inTok: out.usage?.input_tokens ?? 0, outTok, fixedCost: outTok ? null : p?.per_image ?? null } };
      });
      return { data: r.value!, mime: 'image/webp', model };
    } : undefined,
    async raw(req: RawRequest): Promise<RawResult> {
      if (req.provider === 'fake') throw new AiUnavailable('The fake provider exists only in tests (fakeAi); no AI call was made');
      const g = await gate([req.model], req.task, req.account, !!req.free);
      const fixed = REASONING.test(req.model);
      const inTok = estimateTokens(req.system, req.user);
      checkInput(g, inTok, [req.user.length]);
      // Reasoning models spend output tokens on thinking before they write: with the caller's tight limit about a
      // quarter of the answers came back empty (and were paid for). They get headroom for the thinking; what is asked
      // and what is recorded stay exactly the same. An answer cut off by the limit is an error, not an empty answer.
      const maxOut = Math.min((req.maxTokens ?? 1000) + (req.provider === 'openai' && fixed ? RAW_REASONING_HEADROOM : 0), g.limits.maxOutputTokens);
      if (req.provider === 'openai' && !openaiClient) throw new AiUnavailable('OpenAI is not configured (OPENAI_API_KEY)');
      if (req.provider === 'anthropic' && !anthropicClient) throw new AiUnavailable('Anthropic is not configured (ANTHROPIC_API_KEY)');
      if (req.provider !== 'openai' && req.provider !== 'anthropic') throw new AiUnavailable(`Unknown provider "${req.provider}"`);
      const t0 = Date.now();
      const r = await metered<{ text: string; temperatureApplied: boolean }>(g, req, { task: req.task, provider: req.provider, model: req.model, version: 'raw', inTok, outMax: maxOut, perAttemptUsd: costOf(g.prices, req.model, inTok, maxOut) ?? 0 }, async (o) => {
        if (req.provider === 'openai') {
          const x = await openaiClient!.responses.create({ model: req.model, instructions: req.system, input: req.user, max_output_tokens: maxOut, ...(fixed ? {} : { temperature: req.temperature }) }, { timeout: o.timeout, maxRetries: 0 });
          if (x.status === 'incomplete') throw new Error(`incomplete: ${x.incomplete_details?.reason ?? 'unknown'}`);
          return { value: { text: x.output_text, temperatureApplied: !fixed }, out: { ok: true, model: x.model, inTok: x.usage?.input_tokens ?? 0, outTok: x.usage?.output_tokens ?? 0 } };
        }
        // The Messages API of this SDK version has no temperature parameter: the call is made without one and reported as such.
        const x = await anthropicClient!.messages.create({ model: req.model, max_tokens: maxOut, system: req.system, messages: [{ role: 'user', content: req.user }] }, { timeout: o.timeout, maxRetries: 0 });
        return { value: { text: x.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join(''), temperatureApplied: false }, out: { ok: true, model: x.model, inTok: x.usage.input_tokens, outTok: x.usage.output_tokens } };
      });
      return { text: r.value!.text, provider: req.provider, model: r.out.model, temperatureApplied: r.value!.temperatureApplied, usage: { input: r.out.inTok, output: r.out.outTok, costUsd: r.cost, ms: Date.now() - t0 } };
    },
    async json<T>(req0: AiRequest<T>): Promise<AiResult<T>> {
      const g = await gate([], req0.task, req0.account, !!req0.free);
      const t = g.task;
      // The task registry's output-token cap applies to this call, then the gateway's output limit.
      const want = Math.min(req0.maxTokens ?? 8000, t?.max_output_tokens ?? Infinity, g.limits.maxOutputTokens);
      const req: AiRequest<T> = { ...req0, ...(t?.openai_model ? { model: t.openai_model } : {}), maxTokens: want };
      // ROUTING (owner, 30 Nov 2026). 1. A model an administrator assigned to the task by name (any provider; the only way
      // Opus is used). 2. Otherwise the default provider (the first of AI_PROVIDER_ORDER, Anthropic by default): for
      // Anthropic the routing table (routine → Haiku, complex → Sonnet); for OpenAI the task's or the caller's model.
      // The provider is never switched silently: if the routed provider has no key, nothing is called.
      let primary: (typeof providers)[number] | undefined, primaryModel: string;
      if (t?.model) {
        const row = g.catalogue.find((m) => m.model === t.model);
        if (!row) throw unpriced(t.model);
        primary = providers.find((p) => p.name === row.provider);
        primaryModel = t.model;
      } else {
        primary = providers.find((p) => p.name === cfg.order[0]) ?? providers[0];
        primaryModel = primary?.name === 'anthropic' ? (t?.complexity === 'complex' ? g.routing.complex : g.routing.routine) : (req.model || primary?.model || '');
      }
      if (!primary) throw new AiUnavailable();
      if (req.providers && !req.providers.includes(primary.name)) throw new AiUnavailable(`The task is routed to ${primary.name} (${primaryModel}), which this request does not allow; no AI call was made`);
      if (!primary.configured || !primary.run) throw new AiUnavailable(`${primary.name === 'anthropic' ? 'Anthropic (Claude), the default provider,' : 'OpenAI'} is not configured (no API key); no AI call was made`);
      if (!priceOf(g.prices, primaryModel)) throw unpriced(primaryModel);
      const allowed = providers.filter((p) => p.configured && p.run && (!req.providers || req.providers.includes(p.name)));
      const schema = providerSchema(req.schema);
      const user = JSON.stringify(req.input);
      const inTok = estimateTokens(req.prompt.text, user);
      checkInput(g, inTok, req.documents, req.records);
      const errors: string[] = [];
      const attempt = async (p: (typeof providers)[number], model: string, keySuffix: string): Promise<AiResult<T> | null> => {
        const t0 = Date.now();
        const r = await metered<T>(g, req, { task: req.task, provider: p.name, model, version: req.prompt.version, inTok, outMax: want, perAttemptUsd: costOf(g.prices, model, inTok, want) ?? 0, keySuffix }, async (o) => {
          const out = await p.run!(req as AiRequest<unknown>, model, schema, user, o);
          let parsed: ReturnType<typeof req.schema.safeParse>;
          let raw: any = undefined;
          try { raw = JSON.parse(out.text); parsed = req.schema.safeParse(raw); } catch { parsed = { success: false, error: { issues: [{ path: [], message: 'invalid JSON' }] } } as any; }
          // Strict structured output cannot carry length limits, so a model may return a list or text that is too long.
          // That is trimmed here (only "too big" problems); anything else still fails.
          if (!parsed.success && raw !== undefined && parsed.error.issues.every((i: any) => i.code === 'too_big')) {
            for (const i of parsed.error.issues as any[]) trimAt(raw, i.path, Number(i.maximum));
            parsed = req.schema.safeParse(raw);
          }
          // An unusable answer was still made and paid for: its tokens and cost are recorded; it is not retried.
          if (!parsed.success) return { out: { ok: false, model: out.model, inTok: out.inTok, outTok: out.outTok, cached: out.cached, error: ('schema: ' + parsed.error.issues.slice(0, 3).map((i: any) => `${i.path.join('.')} ${i.message}`).join('; ')).slice(0, 200) } };
          return { value: parsed.data, out: { ok: true, model: out.model, inTok: out.inTok, outTok: out.outTok, cached: out.cached } };
        }, req.timeoutMs).catch((e) => { if (e instanceof AiUnavailable) throw e; errors.push(`${p.name}: ${errText(e)}`); return null; });
        if (!r) return null;
        if (!r.out.ok) { errors.push(`${p.name}: ${r.out.error}`); return null; }
        return { data: r.value as T, provider: p.name, model: r.out.model, promptVersion: req.prompt.version, usage: { input: r.out.inTok, output: r.out.outTok, cached: r.out.cached ?? 0, costUsd: r.cost, ms: Date.now() - t0 } };
      };
      const first = await attempt(primary, primaryModel, '');
      if (first) return first;
      // No automatic escalation (brief 6.5): only the fallback model an administrator assigned to the primary model in
      // the catalogue, and only when it is not more expensive and its provider is allowed for this request.
      const fb = g.catalogue.find((x) => x.model === primaryModel)?.fallback_model ?? null;
      const fbRow = fb ? g.catalogue.find((x) => x.model === fb) : null;
      const fbProvider = fbRow ? allowed.find((p) => p.name === fbRow.provider) : null;
      if (fb && fbRow && fbProvider && priceOf(g.prices, fb) && unit(g.prices, fb) <= unit(g.prices, primaryModel)) {
        const second = await attempt(fbProvider, fb, '#fallback');
        if (second) return second;
      } else errors.push(fb ? `fallback ${fb} not used (not available, its provider not allowed here, or more expensive than ${primaryModel}: no automatic escalation)` : 'no fallback model is assigned: the failure is recorded for review (no automatic escalation)');
      throw new Error(`The AI request failed — ${errors.join(' | ')}`);
    },
  };
}

/** The same gateway for one authenticated account (Ask aipolicy): every call carries the account, and an idempotency key
 *  (if given) derived per call, so a repeated request is refused at its first AI call and never billed twice. */
export function forAccount(ai: Ai, account: string, idempotencyKey?: string): Ai {
  let n = 0;
  const m = (task: string): Metering => ({ account, ...(idempotencyKey ? { idempotencyKey: `${idempotencyKey}:${task}:${++n}` } : {}) });
  return {
    status: () => ai.status(),
    json: (req) => ai.json({ ...req, ...m(req.task) }),
    ...(ai.raw ? { raw: (req: RawRequest) => ai.raw!({ ...req, ...m(req.task) }) } : {}),
    ...(ai.embed ? { embed: (req: { task: string; texts: string[] }) => ai.embed!({ ...req, ...m(req.task) }) } : {}),
    ...(ai.image ? { image: (req: { task: string; prompt: string }) => ai.image!({ ...req, ...m(req.task) }) } : {}),
  };
}

/** The same gateway for ONE free question of a free account (Ask aipolicy, owner 2 Dec 2026): every call carries the
 *  account (for the usage log) and is charged to the operational ledger, share "manual" (gate above). */
export function forFreeQuestion(ai: Ai, account: string, idempotencyKey?: string): Ai {
  let n = 0;
  const m = (task: string): Metering => ({ account, free: true, ...(idempotencyKey ? { idempotencyKey: `${idempotencyKey}:${task}:${++n}` } : {}) });
  return {
    status: () => ai.status(),
    json: (req) => ai.json({ ...req, ...m(req.task) }),
    ...(ai.raw ? { raw: (req: RawRequest) => ai.raw!({ ...req, ...m(req.task) }) } : {}),
    ...(ai.embed ? { embed: (req: { task: string; texts: string[] }) => ai.embed!({ ...req, ...m(req.task) }) } : {}),
    ...(ai.image ? { image: (req: { task: string; prompt: string }) => ai.image!({ ...req, ...m(req.task) }) } : {}),
  };
}

/** A stand-in for tests and local development without keys: returns whatever the handler gives for each task. It never
 *  contacts a provider and is never used by the server, the worker or a job (test/ai-gateway.test.ts checks this). */
export function fakeAi(handler: (task: string, input: any) => unknown): Ai {
  return {
    // A 1×1 webp: enough to exercise storage and serving.
    image: async () => ({ data: Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64'), mime: 'image/webp', model: 'fake-image' }),
    status: () => ({ enabled: true, providers: [{ name: 'fake', model: 'fake', configured: true }] }),
    // Deterministic bag-of-words vectors: similar texts get similar vectors, enough to test semantic search.
    embed: async ({ texts }) => ({ model: 'fake-embed', vectors: texts.map((t) => { const v = new Array(64).fill(0); for (const w of t.toLowerCase().split(/\W+/).filter((x) => x.length > 2)) { let h = 0; for (const ch of w) h = (h * 31 + ch.charCodeAt(0)) >>> 0; v[h % 64] += 1; } const n = Math.hypot(...v) || 1; return v.map((x) => x / n); }) }),
    async raw(req: RawRequest) {
      const r = handler(req.task, { system: req.system, user: req.user, provider: req.provider, model: req.model, temperature: req.temperature });
      return { text: typeof r === 'string' ? r : JSON.stringify(r), provider: req.provider, model: req.model, temperatureApplied: true, usage: { input: 420, output: 70, costUsd: null, ms: 1 } };
    },
    async json<T>(req: AiRequest<T>) {
      return { data: req.schema.parse(handler(req.task, req.input)), provider: 'fake', model: req.model ?? 'fake', promptVersion: req.prompt.version, usage: { input: 1000, output: 400, cached: 0, costUsd: null, ms: 1 } };
    },
  };
}
