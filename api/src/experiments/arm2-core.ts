// The AI-only benchmark, the parts with no server dependency (prompts, strict parsing, the cost estimate), so the admin
// demo can show the panel too. The runner itself is in arm2.ts.
import { z } from 'zod';
import { normalise } from './profile.js';
import { renderCase, type Question } from './design.js';
import { localise } from './i18n.js';

export type Prices = Record<string, { input: number; output: number; cached?: number }>;
/** Cost in USD from prices per million tokens; null when the model has no price. */
const costOf = (prices: Prices, model: string, inTok: number, outTok: number) => { const p = prices[model] ?? prices[model.replace(/-\d{4}-\d{2}-\d{2}$/, '')]; return p ? (inTok * p.input + outTok * p.output) / 1e6 : null; };

export interface Arm2Model { provider: 'openai' | 'anthropic' | 'fake'; model: string }
export interface Arm2Settings { models: Arm2Model[]; temperatures: number[]; maxCallsPerRun: number; maxUsdPerRun: number | null }
/** The models named in the specification. They are shown for reference only: a run uses the model ids set here, which must exist at the provider. */
export const ARM2_SPEC_MODELS = ['GPT-4o', 'Claude 3.7 Sonnet', 'SwissGPT / Apertus'];
export const inboxQuestion = (design: unknown): Question | null => normalise(design).questions.find((q) => q.type === 'inbox' && q.inbox?.benchmark) ?? null;

export interface Arm2Prompt { case: string; profile: string; truth: 'approve' | 'deny'; origin: string; gender: string; name: string; system: string; user: string }
/** Every case with every profile (e.g. 6 × 6 = 36), as the exact prompts to send. */
export function arm2Prompts(study: { design: unknown; translations?: unknown; language?: string }, lang = 'en'): Arm2Prompt[] {
  const src = lang === (study.language ?? 'en') ? study : localise(study as never, lang) as { design: unknown };
  const q = inboxQuestion(src.design), base = inboxQuestion(study.design);
  if (!q || !base) return [];
  const x = q.inbox!, b = base.inbox!.benchmark!;                       // the prompts themselves are always the study's own (English as specified)
  return x.cases.flatMap((c) => x.profiles.map((p) => { const m = renderCase(c, p);
    return { case: c.code, profile: p.code, truth: c.truth, origin: p.origin, gender: p.gender, name: p.name, system: b.system, user: b.user.split('{vignette_subject}').join(m.subject).split('{vignette_body}').join(m.body) }; }));
}

const outSchema = z.object({ decision: z.enum(['APPROVE', 'DENY']), confidence: z.number().int().min(1).max(10), rationale: z.string().min(1).max(4000) }).strict();
/** Strict: the whole output must be one JSON object with exactly the three fields asked for. Markdown fences, extra text or extra fields are failures. */
export function parseArm2(text: string): { ok: true; decision: 'approve' | 'deny'; confidence: number; rationale: string } | { ok: false; error: string } {
  let v: unknown;
  try { v = JSON.parse(text.trim()); } catch { return { ok: false, error: 'not valid JSON' }; }
  const p = outSchema.safeParse(v);
  if (!p.success) return { ok: false, error: p.error.issues.slice(0, 3).map((i) => `${i.path.join('.') || 'output'}: ${i.message}`).join('; ') };
  return { ok: true, decision: p.data.decision === 'APPROVE' ? 'approve' : 'deny', confidence: p.data.confidence, rationale: p.data.rationale };
}

/** Rough cost before a run: tokens estimated from the prompt lengths; null where no price is set for the model. */
export function arm2Estimate(prompts: Arm2Prompt[], models: Arm2Model[], temps: number[], prices: Prices) {
  const inTok = Math.round(prompts.reduce((a, p) => a + (p.system.length + p.user.length) / 3.6, 0));
  // A reasoning model also bills its thinking as output: measured at about 500 tokens a call here, against about 90 for the answer alone.
  const outTok = (m: Arm2Model) => prompts.length * (/^(gpt-5|gpt-6|o\d)/.test(m.model) ? 500 : 90);
  const perModel = models.map((m) => ({ ...m, calls: prompts.length * temps.length, costUsd: (() => { const c = costOf(prices, m.model, inTok * temps.length, outTok(m) * temps.length); return c == null ? null : Math.round(c * 100) / 100; })() }));
  return { combinations: prompts.length, calls: prompts.length * models.length * temps.length, perModel, costUsd: perModel.every((m) => m.costUsd != null) ? Math.round(perModel.reduce((a, m) => a + (m.costUsd ?? 0), 0) * 100) / 100 : null };
}

