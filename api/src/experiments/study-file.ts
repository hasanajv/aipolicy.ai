// A study as a file: the complete, reviewable definition of one study (texts, plan, design) in the Lab's own model.
//   npm run lab:import-study -- data/studies/module-2-conjoint.json
// Importing creates the study as a DRAFT (protocol version 1) when its slug does not exist yet. It never overwrites,
// never launches and never deletes: run it twice and the second run reports "already exists".
import fs from 'node:fs';
import { z } from 'zod';
import type { Db } from '../db.js';
import { designSchema } from './design.js';

export const checklistItem = z.object({ id: z.string().regex(/^[a-z0-9_]{1,30}$/), text: z.string().trim().min(5).max(600) }).strict();

export const studyFileSchema = z.object({
  _note: z.string().optional(),
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]{1,47}$/),
  title: z.string().trim().min(3).max(140),
  scientific_title: z.string().trim().max(300).default(''),
  language: z.string().regex(/^[a-z]{2}$/).default('en'),
  summary: z.string().trim().max(800),
  eligibility: z.string().trim().max(300).default(''),
  duration_text: z.string().trim().max(60).default(''),
  minutes: z.number().int().min(1).max(60),
  target_n: z.number().int().min(10).max(100_000),
  jurisdictions: z.array(z.string().trim().min(1).max(40)).max(40).default([]),
  question: z.string().trim().max(1500).default(''),
  hypotheses: z.string().trim().max(3000).default(''),
  analysis_plan: z.string().trim().max(4000).default(''),
  consent_text: z.string().trim().min(1).max(4000),
  thanks_text: z.string().trim().max(4000),
  launch_checklist: z.array(checklistItem).max(12).default([]),
  design: designSchema,
}).strict().superRefine((s, ctx) => {
  if (new Set(s.launch_checklist.map((i) => i.id)).size !== s.launch_checklist.length) ctx.addIssue({ code: 'custom', message: 'checklist ids must be unique', path: ['launch_checklist'] });
});
export type StudyFile = z.infer<typeof studyFileSchema>;

export type ImportResult = { status: 'created'; id: string; slug: string; title: string } | { status: 'exists'; id: string; slug: string; title: string; studyStatus: string };

/** Creates the study in `file` (a path, or an already-parsed object) as a draft. Idempotent by slug. */
export async function importStudy(db: Db, file: string | unknown, { by }: { by: string }): Promise<ImportResult> {
  const raw = typeof file === 'string' ? JSON.parse(fs.readFileSync(file, 'utf8')) : file;
  const parsed = studyFileSchema.safeParse(raw);
  if (!parsed.success) throw new Error('The study file is not valid: ' + parsed.error.issues.slice(0, 8).map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
  const s = parsed.data;
  const { rows } = await db.query<{ id: string }>(`INSERT INTO experiments (slug, title, scientific_title, language, summary, eligibility, duration_text, minutes, target_n, jurisdictions,
      question, hypotheses, analysis_plan, consent_text, thanks_text, launch_checklist, design, created_by, status)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17::jsonb,$18,'draft') ON CONFLICT (slug) DO NOTHING RETURNING id`,
    [s.slug, s.title, s.scientific_title, s.language, s.summary, s.eligibility, s.duration_text, s.minutes, s.target_n, s.jurisdictions, s.question, s.hypotheses, s.analysis_plan,
      s.consent_text, s.thanks_text, JSON.stringify(s.launch_checklist.map((i) => ({ ...i, done: false, by: null, at: null }))), JSON.stringify(s.design), by]);
  if (!rows[0]) {
    const e = (await db.query<{ id: string; title: string; status: string }>('SELECT id, title, status FROM experiments WHERE slug = $1', [s.slug])).rows[0]!;
    return { status: 'exists', id: e.id, slug: s.slug, title: e.title, studyStatus: e.status };
  }
  await db.query('INSERT INTO experiment_events (experiment_id, actor, action, note) VALUES ($1,$2,$3,$4)', [rows[0].id, by, 'created', 'Imported from a study file as a draft (protocol version 1). Not launched.']);
  return { status: 'created', id: rows[0].id, slug: s.slug, title: s.title };
}
