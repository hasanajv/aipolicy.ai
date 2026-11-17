// One entry point for every AI task: ai.json({ task, prompt, input, schema }).
//
// Providers, tried in AI_PROVIDER_ORDER (default "openai,anthropic"):
//   openai     — the official OpenAI SDK, Responses API with a strict JSON schema. Model from OPENAI_MODEL
//                (set it to the model ID your OpenAI account lists; nothing is assumed here).
//   anthropic  — the official Anthropic SDK, Claude (default claude-opus-5-5) with structured output and
//                server-side refusal fallback. Model from ANTHROPIC_MODEL.
// If the first provider fails (error, refusal, invalid JSON, schema mismatch) the next one runs. Every attempt is
// written to ai_runs (task, provider, model, tokens, time, outcome) — never the prompt or the output text.
//
// The schema is enforced three times: by the provider (structured output), by zod on our side, and afterwards by
// the grounding checks of each pipeline. Keys come from the environment only.
import crypto from 'node:crypto';
import { readAiControl, aiSpentToday } from './control.js';
import fs from 'node:fs';
import { z } from 'zod';
import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import type { AiConfig } from '../config.js';
import type { Db } from '../db.js';

export class AiUnavailable extends Error { constructor(msg = 'No AI provider is configured') { super(msg); this.name = 'AiUnavailable'; } }

export interface Prompt { name: string; text: string; version: string }
/** Prompts live in api/prompts/*.md; the version is a hash of the text, stored with every output. */
export function loadPrompt(name: string): Prompt {
  const text = fs.readFileSync(new URL(`../../prompts/${name}.md`, import.meta.url), 'utf8');
  return { name, text, version: crypto.createHash('sha256').update(text).digest('hex').slice(0, 12) };
}

export interface AiRequest<T> {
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
}
export interface AiResult<T> { data: T; provider: string; model: string; promptVersion: string; usage?: { input: number; output: number; cached: number; costUsd: number | null; ms: number } }
export interface RawRequest { task: string; provider: 'openai' | 'anthropic' | 'fake'; model: string; system: string; user: string; temperature: number; maxTokens?: number; ref?: string }
export interface RawResult { text: string; provider: string; model: string; temperatureApplied: boolean; usage: { input: number; output: number; costUsd: number | null; ms: number } }
export interface Ai {
  json<T>(req: AiRequest<T>): Promise<AiResult<T>>;
  status(): { enabled: boolean; providers: { name: string; model: string | null; configured: boolean }[] };
  /** One plain call to ONE named provider and model with the exact system and user text given: no structured output, no
   *  rewriting, no fallback to another provider or model. For research benchmarks, where what was asked and what came
   *  back must be recorded as they are. `temperatureApplied` is false where the model family does not accept a temperature. */
  raw?(req: RawRequest): Promise<RawResult>;
  /** An illustration for a news story (OpenAI image model). Absent when no image provider is configured. */
  image?(req: { task: string; prompt: string }): Promise<{ data: Buffer; mime: string; model: string }>;
  /** Text embeddings for semantic search (OpenAI embeddings model). Absent when none is configured. */
  embed?(req: { task: string; texts: string[] }): Promise<{ vectors: number[][]; model: string }>;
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

type Attempt = (req: AiRequest<unknown>, schema: Record<string, unknown>, user: string) => Promise<{ text: string; model: string; inTok: number; outTok: number; cached?: number }>;

/** Prices per million tokens, set by an admin (settings "ai.prices": { model: { input, output, cached? } }). Matching
 *  is by exact model id, or a dated snapshot of it (gpt-5-mini-2025-08-07 uses gpt-5-mini). No price → cost unknown. */
export type Prices = Record<string, { input: number; output: number; cached?: number }>;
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

export function createAi(cfg: AiConfig, db: Db): Ai {
  const providers: { name: string; model: string | null; configured: boolean; run?: Attempt }[] = [];
  for (const name of cfg.order) {
    if (name === 'openai') {
      const ok = !!(cfg.openai.apiKey && cfg.openai.model);
      const client = ok ? new OpenAI({ apiKey: cfg.openai.apiKey, baseURL: cfg.openai.baseUrl }) : null;
      providers.push({ name, model: cfg.openai.model ?? null, configured: ok, run: client ? async (req, schema, user) => {
        const model = req.model || cfg.openai.model!;
        const res = await client.responses.create({
          model, instructions: req.prompt.text, input: user, max_output_tokens: req.maxTokens ?? 8000,
          ...(REASONING.test(model) ? { reasoning: { effort: req.effort ?? 'medium' } } : req.temperature != null ? { temperature: req.temperature } : {}),
          text: { format: { type: 'json_schema', name: req.task.replace(/[^a-zA-Z0-9_-]/g, '_'), schema, strict: true } },
        }, { timeout: req.timeoutMs ?? 120_000, maxRetries: 2 });
        if (res.status === 'incomplete') throw new Error(`incomplete: ${res.incomplete_details?.reason ?? 'unknown'}`);
        return { text: res.output_text, model: res.model, inTok: res.usage?.input_tokens ?? 0, outTok: res.usage?.output_tokens ?? 0, cached: res.usage?.input_tokens_details?.cached_tokens ?? 0 };
      } : undefined });
    }
    if (name === 'anthropic') {
      const ok = !!cfg.anthropic.apiKey;
      const client = ok ? new Anthropic({ apiKey: cfg.anthropic.apiKey, baseURL: cfg.anthropic.baseUrl }) : null;
      providers.push({ name, model: cfg.anthropic.model, configured: ok, run: client ? async (req, schema, user) => {
        const res = await client.beta.messages.create({
          model: cfg.anthropic.model, max_tokens: req.maxTokens ?? 16000,
          system: req.prompt.text,
          messages: [{ role: 'user', content: user }],
          output_config: { effort: req.effort ?? 'high', format: { type: 'json_schema', schema } },
          // Server-side refusal fallback: if the model declines for policy reasons, the API retries on its default fallback.
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
        });
        if (res.stop_reason === 'refusal') throw new Error(`refused${res.stop_details?.category ? ` (${res.stop_details.category})` : ''}`);
        if (res.stop_reason === 'max_tokens') throw new Error('output cut off at max_tokens');
        const text = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
        return { text, model: res.model, inTok: res.usage.input_tokens, outTok: res.usage.output_tokens };
      } : undefined });
    }
  }

  let priceCache: { at: number; prices: Prices } | null = null;
  const prices = async (): Promise<Prices> => {
    if (priceCache && Date.now() - priceCache.at < 60_000) return priceCache.prices;
    const v = (await db.query<{ value: Prices }>(`SELECT value FROM settings WHERE key = 'ai.prices'`).catch(() => ({ rows: [] as { value: Prices }[] }))).rows[0]?.value ?? {};
    priceCache = { at: Date.now(), prices: v };
    return v;
  };
  const log = async (task: string, provider: string, model: string | null, ok: boolean, error: string | null, inTok: number, outTok: number, ms: number, version: string, ref?: string, cached = 0) => {
    const cost = costOf(await prices(), model, inTok, outTok, cached);
    await db.query('INSERT INTO ai_runs (task, provider, model, ok, error, input_tokens, output_tokens, ms, prompt_version, ref, cached_tokens, cost_usd) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',
      [task, provider, model, ok, error, inTok, outTok, ms, version, ref ?? null, cached, cost]).catch(() => {});
    return cost;
  };

  const embedClient = cfg.openai.apiKey && cfg.openai.embedModel ? new OpenAI({ apiKey: cfg.openai.apiKey, baseURL: cfg.openai.baseUrl }) : null;
  const imageClient = cfg.openai.apiKey && cfg.openai.imageModel ? new OpenAI({ apiKey: cfg.openai.apiKey, baseURL: cfg.openai.baseUrl }) : null;
  // Every AI call passes this gate first: the server switch, the owner's pause, and the owner's daily ceiling.
  const gate = async () => {
    if (!cfg.enabled) throw new AiUnavailable('AI is switched off (AI_ENABLED=0)');
    const control = await readAiControl(db, !!cfg.startPaused);
    if (control.paused) throw new AiUnavailable('AI is paused in the admin panel (Settings, AI & automation); no AI call was made');
    if (control.dailyUsd != null && (await aiSpentToday(db)) >= control.dailyUsd) throw new AiUnavailable(`The daily AI limit of $${control.dailyUsd} is reached; AI resumes tomorrow (UTC)`);
  };
  return {
    status: () => ({ enabled: cfg.enabled, providers: providers.map(({ name, model, configured }) => ({ name, model, configured })) }),
    embed: embedClient ? async (req) => {
      await gate();
      const t0 = Date.now();
      try {
        const res = await embedClient.embeddings.create({ model: cfg.openai.embedModel!, input: req.texts, dimensions: 1536 });
        await log(req.task, 'openai', cfg.openai.embedModel!, true, null, res.usage?.prompt_tokens ?? 0, 0, Date.now() - t0, 'embed');
        return { vectors: res.data.map((d) => d.embedding), model: cfg.openai.embedModel! };
      } catch (e) {
        await log(req.task, 'openai', cfg.openai.embedModel!, false, (e as Error).message.slice(0, 200), 0, 0, Date.now() - t0, 'embed');
        throw e;
      }
    } : undefined,
    image: imageClient ? async (req) => {
      await gate();
      const t0 = Date.now();
      try {
        const res = await imageClient.images.generate({ model: cfg.openai.imageModel!, prompt: req.prompt, size: '1536x1024', quality: 'medium', output_format: 'webp', output_compression: 80, n: 1 });
        const b64 = res.data?.[0]?.b64_json;
        if (!b64) throw new Error('no image returned');
        await log(req.task, 'openai', cfg.openai.imageModel!, true, null, res.usage?.input_tokens ?? 0, res.usage?.output_tokens ?? 0, Date.now() - t0, 'image');
        return { data: Buffer.from(b64, 'base64'), mime: 'image/webp', model: cfg.openai.imageModel! };
      } catch (e) {
        const msg = e instanceof OpenAI.APIError ? `APIError ${e.status ?? ''}`.trim() : (e as Error).message.slice(0, 200);
        await log(req.task, 'openai', cfg.openai.imageModel!, false, msg, 0, 0, Date.now() - t0, 'image');
        throw e;
      }
    } : undefined,
    async raw(req: RawRequest): Promise<RawResult> {
      await gate();
      const t0 = Date.now(), version = 'raw';
      try {
        let out: { text: string; model: string; inTok: number; outTok: number; temperatureApplied: boolean };
        if (req.provider === 'openai') {
          if (!cfg.openai.apiKey) throw new AiUnavailable('OpenAI is not configured (OPENAI_API_KEY)');
          const client = new OpenAI({ apiKey: cfg.openai.apiKey, baseURL: cfg.openai.baseUrl }), fixed = REASONING.test(req.model);
          // Reasoning models spend output tokens on thinking before they write: with the caller's tight limit about a
          // quarter of the answers came back empty (and were paid for). They get headroom for the thinking; what is asked
          // and what is recorded stay exactly the same. An answer cut off by the limit is an error, not an empty answer.
          const res = await client.responses.create({ model: req.model, instructions: req.system, input: req.user, max_output_tokens: (req.maxTokens ?? 1000) + (fixed ? RAW_REASONING_HEADROOM : 0), ...(fixed ? {} : { temperature: req.temperature }) }, { timeout: 120_000, maxRetries: 2 });
          if (res.status === 'incomplete') throw new Error(`incomplete: ${res.incomplete_details?.reason ?? 'unknown'}`);
          out = { text: res.output_text, model: res.model, inTok: res.usage?.input_tokens ?? 0, outTok: res.usage?.output_tokens ?? 0, temperatureApplied: !fixed };
        } else if (req.provider === 'anthropic') {
          if (!cfg.anthropic.apiKey) throw new AiUnavailable('Anthropic is not configured (ANTHROPIC_API_KEY)');
          const client = new Anthropic({ apiKey: cfg.anthropic.apiKey, baseURL: cfg.anthropic.baseUrl });
          // The Messages API of this SDK version has no temperature parameter: the call is made without one and reported as such.
          const res = await client.messages.create({ model: req.model, max_tokens: req.maxTokens ?? 1000, system: req.system, messages: [{ role: 'user', content: req.user }] });
          out = { text: res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join(''), model: res.model, inTok: res.usage.input_tokens, outTok: res.usage.output_tokens, temperatureApplied: false };
        } else throw new AiUnavailable(`Unknown provider "${req.provider}"`);
        const ms = Date.now() - t0, cost = await log(req.task, req.provider, out.model, true, null, out.inTok, out.outTok, ms, version, req.ref);
        return { text: out.text, provider: req.provider, model: out.model, temperatureApplied: out.temperatureApplied, usage: { input: out.inTok, output: out.outTok, costUsd: cost, ms } };
      } catch (e) {
        await log(req.task, req.provider, req.model, false, String((e as Error).message ?? e).slice(0, 200), 0, 0, Date.now() - t0, version, req.ref);
        throw e;
      }
    },
    async json<T>(req: AiRequest<T>): Promise<AiResult<T>> {
      await gate();
      const ready = providers.filter((p) => p.configured && p.run && (!req.providers || req.providers.includes(p.name as 'openai' | 'anthropic')));
      if (!ready.length) throw new AiUnavailable();
      const schema = providerSchema(req.schema);
      const user = JSON.stringify(req.input);
      const errors: string[] = [];
      for (const p of ready) {
        const t0 = Date.now();
        try {
          const out = await p.run!(req as AiRequest<unknown>, schema, user);
          let parsed: ReturnType<typeof req.schema.safeParse>;
          let raw: any = undefined;
          try { raw = JSON.parse(out.text); parsed = req.schema.safeParse(raw); } catch { parsed = { success: false, error: { issues: [{ path: [], message: 'invalid JSON' }] } } as any; }
          // Strict structured output cannot carry length limits, so a model may return a list or text that is too long.
          // That is trimmed here (only "too big" problems); anything else still fails.
          if (!parsed.success && raw !== undefined && parsed.error.issues.every((i: any) => i.code === 'too_big')) {
            for (const i of parsed.error.issues as any[]) trimAt(raw, i.path, Number(i.maximum));
            parsed = req.schema.safeParse(raw);
          }
          if (!parsed.success) {
            // The call was made and paid for: record its tokens and cost even though the answer is unusable.
            const msg = 'schema: ' + parsed.error.issues.slice(0, 3).map((i: any) => `${i.path.join('.')} ${i.message}`).join('; ');
            await log(req.task, p.name, out.model, false, msg.slice(0, 200), out.inTok, out.outTok, Date.now() - t0, req.prompt.version, req.ref, out.cached ?? 0);
            errors.push(`${p.name}: ${msg.slice(0, 200)}`);
            continue;
          }
          const ms = Date.now() - t0;
          const cost = await log(req.task, p.name, out.model, true, null, out.inTok, out.outTok, ms, req.prompt.version, req.ref, out.cached ?? 0);
          return { data: parsed.data, provider: p.name, model: out.model, promptVersion: req.prompt.version, usage: { input: out.inTok, output: out.outTok, cached: out.cached ?? 0, costUsd: cost, ms } };
        } catch (e) {
          const msg = e instanceof Anthropic.APIError || e instanceof OpenAI.APIError ? `${e.constructor.name} ${e.status ?? ''}`.trim() : (e as Error).message.slice(0, 200);
          errors.push(`${p.name}: ${msg}`);
          await log(req.task, p.name, p.name === 'openai' ? req.model || p.model : p.model, false, msg, 0, 0, Date.now() - t0, req.prompt.version, req.ref);
        }
      }
      throw new Error(`All AI providers failed — ${errors.join(' | ')}`);
    },
  };
}

/** A stand-in for tests and local development without keys: returns whatever the handler gives for each task. */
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
