// Experiment designs: what a study shows to respondents, and how answers are checked.
//
// An experiment has one or more *versions* (conditions). Each respondent is randomly assigned one version,
// sees its introduction (for example a short scenario about an automated decision), then answers questions.
// A question can be limited to some versions. Question types:
//   single   — one option        multi — several options      scale — a number on a labelled scale (e.g. 1–7)
//   text     — a short answer    longtext — a longer answer (stored as typed; avoid asking for personal data)
import crypto from 'node:crypto';
import { z } from 'zod';

const id = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,23}$/, 'lowercase letters, digits, - or _');
const option = z.object({ code: id, label: z.string().trim().min(1).max(200) }).strict();

export const questionSchema = z.object({
  id,
  type: z.enum(['single', 'multi', 'scale', 'text', 'longtext']),
  prompt: z.string().trim().min(1).max(600),
  help: z.string().trim().max(400).optional().default(''),
  required: z.boolean().default(true),
  options: z.array(option).max(15).optional(),
  randomize: z.boolean().optional().default(false),
  scale: z.object({ min: z.number().int().min(0).max(1), max: z.number().int().min(3).max(11), minLabel: z.string().trim().max(60).default(''), maxLabel: z.string().trim().max(60).default('') }).strict().optional(),
  conditions: z.array(id).max(6).optional().default([]),   // empty = every version
}).strict().superRefine((q, ctx) => {
  if ((q.type === 'single' || q.type === 'multi') && (!q.options || q.options.length < 2)) ctx.addIssue({ code: 'custom', message: 'needs at least two options', path: ['options'] });
  if (q.options && new Set(q.options.map((o) => o.code)).size !== q.options.length) ctx.addIssue({ code: 'custom', message: 'option codes must be unique', path: ['options'] });
  if (q.type === 'scale' && !q.scale) ctx.addIssue({ code: 'custom', message: 'needs a scale', path: ['scale'] });
});

export const designSchema = z.object({
  conditions: z.array(z.object({ id, name: z.string().trim().min(1).max(80), intro: z.string().trim().max(3000).default('') }).strict()).min(1).max(6),
  questions: z.array(questionSchema).max(40),
}).strict().superRefine((d, ctx) => {
  const cids = new Set(d.conditions.map((c) => c.id));
  if (cids.size !== d.conditions.length) ctx.addIssue({ code: 'custom', message: 'version ids must be unique', path: ['conditions'] });
  if (new Set(d.questions.map((q) => q.id)).size !== d.questions.length) ctx.addIssue({ code: 'custom', message: 'question ids must be unique', path: ['questions'] });
  d.questions.forEach((q, i) => q.conditions.forEach((c) => { if (!cids.has(c)) ctx.addIssue({ code: 'custom', message: `unknown version "${c}"`, path: ['questions', i, 'conditions'] }); }));
});
export type Design = z.infer<typeof designSchema>;
export type Question = Design['questions'][number];

export const questionsFor = (d: Design, condition: string) => d.questions.filter((q) => !q.conditions.length || q.conditions.includes(condition));

/** Checks a respondent's answers against the questions their version showed. Returns cleaned answers or an error. */
export function checkAnswers(d: Design, condition: string, raw: unknown): { ok: true; answers: Record<string, string | string[] | number> } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'answers' };
  const input = raw as Record<string, unknown>;
  const qs = questionsFor(d, condition);
  const allowed = new Set(qs.map((q) => q.id));
  for (const k of Object.keys(input)) if (!allowed.has(k)) return { ok: false, error: `unknown:${k}` };
  const out: Record<string, string | string[] | number> = {};
  for (const q of qs) {
    const v = input[q.id];
    const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
    if (empty) { if (q.required) return { ok: false, error: `required:${q.id}` }; continue; }
    const codes = new Set((q.options ?? []).map((o) => o.code));
    if (q.type === 'single') { if (typeof v !== 'string' || !codes.has(v)) return { ok: false, error: `invalid:${q.id}` }; out[q.id] = v; }
    else if (q.type === 'multi') {
      if (!Array.isArray(v) || v.length > codes.size || v.some((x) => typeof x !== 'string' || !codes.has(x)) || new Set(v).size !== v.length) return { ok: false, error: `invalid:${q.id}` };
      out[q.id] = v as string[];
    } else if (q.type === 'scale') {
      if (typeof v !== 'number' || !Number.isInteger(v) || v < q.scale!.min || v > q.scale!.max) return { ok: false, error: `invalid:${q.id}` };
      out[q.id] = v;
    } else {
      if (typeof v !== 'string' || v.length > (q.type === 'text' ? 300 : 3000)) return { ok: false, error: `invalid:${q.id}` };
      out[q.id] = v.trim();
    }
  }
  return { ok: true, answers: out };
}

/** The pre-registered protocol: everything that must not change once a study is approved. */
export function protocolHash(e: { title: string; question: string; hypotheses: string; analysis_plan: string; target_n: number; consent_text: string; design: unknown }) {
  const stable = (v: unknown): unknown => Array.isArray(v) ? v.map(stable) : v && typeof v === 'object'
    ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, stable((v as Record<string, unknown>)[k])])) : v;
  const body = JSON.stringify(stable({ title: e.title, question: e.question, hypotheses: e.hypotheses, analysis_plan: e.analysis_plan, target_n: e.target_n, consent_text: e.consent_text, design: e.design }));
  return crypto.createHash('sha256').update(body).digest('hex');
}

/** Duration in coarse buckets only (it can otherwise help re-identify someone). */
export const durationBucket = (sec: unknown) => {
  const s = Number(sec);
  if (!Number.isFinite(s) || s <= 0) return null;
  return [30, 60, 120, 300, 600, 1200, 1800].find((b) => s <= b) ?? 3600;
};
