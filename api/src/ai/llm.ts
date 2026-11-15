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
}
export interface AiResult<T> { data: T; provider: string; model: string; promptVersion: string }
export interface Ai {
  json<T>(req: AiRequest<T>): Promise<AiResult<T>>;
  status(): { enabled: boolean; providers: { name: string; model: string | null; configured: boolean }[] };
  /** An illustration for a news story (OpenAI image model). Absent when no image provider is configured. */
  image?(req: { task: string; prompt: string }): Promise<{ data: Buffer; mime: string; model: string }>;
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

type Attempt = (req: AiRequest<unknown>, schema: Record<string, unknown>, user: string) => Promise<{ text: string; model: string; inTok: number; outTok: number }>;

export function createAi(cfg: AiConfig, db: Db): Ai {
  const providers: { name: string; model: string | null; configured: boolean; run?: Attempt }[] = [];
  for (const name of cfg.order) {
    if (name === 'openai') {
      const ok = !!(cfg.openai.apiKey && cfg.openai.model);
      const client = ok ? new OpenAI({ apiKey: cfg.openai.apiKey, baseURL: cfg.openai.baseUrl }) : null;
      providers.push({ name, model: cfg.openai.model ?? null, configured: ok, run: client ? async (req, schema, user) => {
        const res = await client.responses.create({
          model: cfg.openai.model!, instructions: req.prompt.text, input: user, max_output_tokens: req.maxTokens ?? 8000,
          text: { format: { type: 'json_schema', name: req.task.replace(/[^a-zA-Z0-9_-]/g, '_'), schema, strict: true } },
        });
        return { text: res.output_text, model: res.model, inTok: res.usage?.input_tokens ?? 0, outTok: res.usage?.output_tokens ?? 0 };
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

  const log = (task: string, provider: string, model: string | null, ok: boolean, error: string | null, inTok: number, outTok: number, ms: number, version: string) =>
    db.query('INSERT INTO ai_runs (task, provider, model, ok, error, input_tokens, output_tokens, ms, prompt_version) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [task, provider, model, ok, error, inTok, outTok, ms, version]).catch(() => {});

  const imageClient = cfg.openai.apiKey && cfg.openai.imageModel ? new OpenAI({ apiKey: cfg.openai.apiKey, baseURL: cfg.openai.baseUrl }) : null;
  return {
    status: () => ({ enabled: cfg.enabled, providers: providers.map(({ name, model, configured }) => ({ name, model, configured })) }),
    image: imageClient ? async (req) => {
      if (!cfg.enabled) throw new AiUnavailable('AI is switched off (AI_ENABLED=0)');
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
    async json<T>(req: AiRequest<T>): Promise<AiResult<T>> {
      if (!cfg.enabled) throw new AiUnavailable('AI is switched off (AI_ENABLED=0)');
      const ready = providers.filter((p) => p.configured && p.run);
      if (!ready.length) throw new AiUnavailable();
      const schema = providerSchema(req.schema);
      const user = JSON.stringify(req.input);
      const errors: string[] = [];
      for (const p of ready) {
        const t0 = Date.now();
        try {
          const out = await p.run!(req as AiRequest<unknown>, schema, user);
          const parsed = req.schema.safeParse(JSON.parse(out.text));
          if (!parsed.success) throw new Error('schema: ' + parsed.error.issues.slice(0, 3).map((i) => `${i.path.join('.')} ${i.message}`).join('; '));
          await log(req.task, p.name, out.model, true, null, out.inTok, out.outTok, Date.now() - t0, req.prompt.version);
          return { data: parsed.data, provider: p.name, model: out.model, promptVersion: req.prompt.version };
        } catch (e) {
          const msg = e instanceof Anthropic.APIError || e instanceof OpenAI.APIError ? `${e.constructor.name} ${e.status ?? ''}`.trim() : (e as Error).message.slice(0, 200);
          errors.push(`${p.name}: ${msg}`);
          await log(req.task, p.name, p.model, false, msg, 0, 0, Date.now() - t0, req.prompt.version);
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
    async json<T>(req: AiRequest<T>) {
      return { data: req.schema.parse(handler(req.task, req.input)), provider: 'fake', model: 'fake', promptVersion: req.prompt.version };
    },
  };
}
