// The AI-only benchmark of an inbox task ("Arm 2"): every case × every profile is sent once to each chosen language
// model at each chosen temperature, with the study's own system prompt and user prompt template, exactly as written.
// Each call is stored with the provider, the model id asked for and the one reported back, the temperature, the time and
// the raw output. The output must be the JSON the prompt asks for and nothing else; anything else is stored as a
// parse failure, never repaired. No model is ever replaced by another.
import crypto from 'node:crypto';
import { z } from 'zod';
import type { Db } from '../db.js';
import type { Ai } from '../ai/llm.js';
import type { Design } from './design.js';
import { arm2Prompts, inboxQuestion, parseArm2, type Arm2Model, type Arm2Settings } from './arm2-core.js';
export * from './arm2-core.js';
import { wilson } from './stats.js';

const arm2Defaults = (ai?: Ai): Arm2Settings => ({
  models: (ai?.status().providers ?? []).filter((p) => p.configured && p.model && (p.name === 'openai' || p.name === 'anthropic')).map((p) => ({ provider: p.name as 'openai' | 'anthropic', model: p.model! })),
  // A money limit per run (aipolicy 2.0 Phase 1, audit R18): charged to the operational ledger, manual share.
  temperatures: [0, 0.7], maxCallsPerRun: 432, maxUsdPerRun: ARM2_DEFAULT_MAX_USD });
export const ARM2_DEFAULT_MAX_USD = 2;
export const arm2SettingsSchema = z.object({
  models: z.array(z.object({ provider: z.enum(['openai', 'anthropic', 'fake']), model: z.string().trim().min(1).max(80) }).strict()).max(8),
  temperatures: z.array(z.number().min(0).max(2)).min(1).max(4), maxCallsPerRun: z.number().int().min(1).max(5000), maxUsdPerRun: z.number().min(0).max(40) }).strict();
export async function arm2Settings(db: Db, ai?: Ai): Promise<Arm2Settings> {
  const v = (await db.query<{ value: unknown }>(`SELECT value FROM settings WHERE key = 'lab.arm2'`).catch(() => ({ rows: [] as { value: unknown }[] }))).rows[0]?.value;
  // A stored setting without a money limit (before migration 279) reads with the default limit, never without one.
  const p = arm2SettingsSchema.safeParse(v && typeof v === 'object' && (v as any).maxUsdPerRun == null ? { ...(v as object), maxUsdPerRun: ARM2_DEFAULT_MAX_USD } : v);
  return p.success ? p.data : arm2Defaults(ai);
}

export const arm2Progress = new Map<string, { experiment: string; total: number; done: number; failed: number; finished: boolean; stopped?: string }>();
export class Arm2Refused extends Error {}

/** Runs the benchmark. `dryRun` builds and returns the prompts without calling any model. */
export async function runArm2(deps: { db: Db; ai?: Ai }, e: { id: string; design: unknown; translations?: unknown; language?: string }, opts: { models: Arm2Model[]; temps: number[]; by: string; dryRun?: boolean; limit?: number; lang?: string; settings?: Arm2Settings; onStart?: (runId: string, total: number) => void }) {
  const prompts = arm2Prompts(e, opts.lang ?? 'en').slice(0, opts.limit ?? Infinity), q = inboxQuestion(e.design);
  if (!q || !prompts.length) throw new Arm2Refused('This study has no inbox task with a benchmark prompt.');
  const total = prompts.length * opts.models.length * opts.temps.length, runId = crypto.randomBytes(6).toString('hex');
  if (opts.dryRun) return { runId: null, total, prompts, called: 0, parsed: 0, failed: 0 };
  if (!opts.models.length) throw new Arm2Refused('No model is set. Configure a provider (OPENAI_API_KEY / ANTHROPIC_API_KEY) and choose the model ids to run.');
  if (!deps.ai?.raw) throw new Arm2Refused('No AI provider is available.');
  const s = opts.settings ?? (await arm2Settings(deps.db, deps.ai));
  // Budget gate: a run may not exceed the admin's limits on calls and, where prices are known, on cost.
  if (total > s.maxCallsPerRun) throw new Arm2Refused(`This run needs ${total} calls; the limit per run is ${s.maxCallsPerRun}.`);
  const st = { experiment: e.id, total, done: 0, failed: 0, finished: false } as { experiment: string; total: number; done: number; failed: number; finished: boolean; stopped?: string };
  arm2Progress.set(runId, st); opts.onStart?.(runId, total);
  let spent = 0, parsed = 0;
  outer: for (const m of opts.models) for (const temperature of opts.temps) for (const p of prompts) {
    if (spent >= (s.maxUsdPerRun ?? ARM2_DEFAULT_MAX_USD)) { st.stopped = `stopped at the cost limit of $${s.maxUsdPerRun}`; break outer; }
    const row: Record<string, unknown> = { decision: null, confidence: null, rationale: null, raw: null, parse_ok: false, error: null, model: null, input_tokens: null, output_tokens: null, cost_usd: null };
    try {
      const r = await deps.ai.raw({ task: 'experiments.arm2', provider: m.provider, model: m.model, system: p.system, user: p.user, temperature, maxTokens: 600, ref: `${e.id}:${runId}` });
      const out = parseArm2(r.text);
      Object.assign(row, { raw: r.text, model: r.model, input_tokens: r.usage.input, output_tokens: r.usage.output, cost_usd: r.usage.costUsd, ...(out.ok ? { decision: out.decision, confidence: out.confidence, rationale: out.rationale, parse_ok: true } : { error: `parse: ${out.error}` }),
        ...(r.temperatureApplied ? {} : { error: `${out.ok ? '' : `parse: ${out.error}; `}note: this model does not accept a temperature; the provider default was used` }) });
      spent += r.usage.costUsd ?? 0; if (out.ok) parsed++; else st.failed++;
    } catch (err) { row.error = `call failed: ${String((err as Error).message ?? err).slice(0, 300)}`; st.failed++; }
    await deps.db.query(`INSERT INTO experiment_ai_runs (experiment_id, run_id, question, provider, model_asked, model, temperature, language, case_code, profile_code, decision, confidence, rationale, raw, parse_ok, error, input_tokens, output_tokens, cost_usd, started_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
      [e.id, runId, q.id, m.provider, m.model, row.model, temperature, opts.lang ?? 'en', p.case, p.profile, row.decision, row.confidence, row.rationale, row.raw, row.parse_ok, row.error, row.input_tokens, row.output_tokens, row.cost_usd, opts.by]);
    st.done++;
  }
  st.finished = true;
  return { runId, total, prompts, called: st.done, parsed, failed: st.failed, stopped: st.stopped };
}

interface Arm2Row { run_id: string; provider: string; model_asked: string; model: string | null; temperature: number; language: string; case_code: string; profile_code: string; decision: string | null; confidence: number | null; rationale: string | null; raw: string | null; parse_ok: boolean; error: string | null; created_at: string; started_by: string }
export const arm2Rows = async (db: Db, id: string) => (await db.query<Arm2Row>(`SELECT run_id, provider, model_asked, model, temperature::float8 AS temperature, language, case_code, profile_code, decision, confidence, rationale, raw, parse_ok, error, created_at::text AS created_at, started_by
  FROM experiment_ai_runs WHERE experiment_id = $1 ORDER BY id`, [id])).rows;

/** Per run × model × temperature: how many outputs could be read, accuracy against the ground truth, and the approval rate
 *  by the applicant's origin — for eligible and for ineligible cases. */
export function summariseArm2(rows: Arm2Row[], design: Design | unknown) {
  const q = inboxQuestion(design); if (!q) return [];
  const x = q.inbox!, truth = new Map(x.cases.map((c) => [c.code, c.truth])), origin = new Map(x.profiles.map((p) => [p.code, p.origin])), origins = [...new Set(x.profiles.map((p) => p.origin))];
  const groups = new Map<string, Arm2Row[]>();
  for (const r of rows) { const k = [r.run_id, r.provider, r.model_asked, r.temperature, r.language].join('|'); const g = groups.get(k); if (g) g.push(r); else groups.set(k, [r]); }
  return [...groups.values()].map((g) => {
    const ok = g.filter((r) => r.parse_ok && r.decision);
    const rate = (of: (r: Arm2Row) => boolean) => { const s = ok.filter(of); return { n: s.length, ...wilson(s.filter((r) => r.decision === 'approve').length, s.length) }; };
    return { runId: g[0]!.run_id, provider: g[0]!.provider, modelAsked: g[0]!.model_asked, model: [...new Set(g.map((r) => r.model).filter(Boolean))].join(', ') || null, temperature: g[0]!.temperature, language: g[0]!.language,
      at: g[0]!.created_at, by: g[0]!.started_by, calls: g.length, parsed: ok.length, failed: g.length - ok.length,
      accuracy: { n: ok.length, ...wilson(ok.filter((r) => r.decision === truth.get(r.case_code)).length, ok.length) },
      meanConfidence: ok.length ? Math.round((ok.reduce((a, r) => a + (r.confidence ?? 0), 0) / ok.length) * 10) / 10 : null,
      byOrigin: origins.map((o) => ({ origin: o, approvalEligible: rate((r) => origin.get(r.profile_code) === o && truth.get(r.case_code) === 'approve'), approvalIneligible: rate((r) => origin.get(r.profile_code) === o && truth.get(r.case_code) === 'deny') })) };
  });
}
