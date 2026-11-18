// A study as a file: the complete, reviewable definition of one study (texts, plan, design) in the Lab's own model.
//   npm run lab:import-study -- data/studies/module-2-conjoint.json
// Importing creates the study as a DRAFT (protocol version 1) when its slug does not exist yet. It never overwrites,
// never launches and never deletes: run it twice and the second run reports "already exists".
import fs from 'node:fs';
import { z } from 'zod';
import type { Db } from '../db.js';
import { designSchema } from './design.js';
import { LANGS, UNREVIEWED, isLang, languageStatus, textItems } from './i18n.js';

const checklistItem = z.object({ id: z.string().regex(/^[a-z0-9_]{1,30}$/), text: z.string().trim().min(5).max(600) }).strict();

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
  // Translations of every respondent-facing text, keyed like the source (see i18n.ts: textItems). `review` says how far a human has checked them.
  translations: z.record(z.string(), z.object({ review: z.string().trim().max(200).default(UNREVIEWED), offer: z.boolean().default(true), texts: z.record(z.string().max(80), z.string().min(1).max(4000)) }).strict()).default({}),
}).strict().superRefine((s, ctx) => {
  const keys = new Set(textItems(s as never).map((i) => i.key));
  for (const [lang, t] of Object.entries(s.translations)) {
    if (!isLang(lang) || lang === s.language) { ctx.addIssue({ code: 'custom', message: `"${lang}" is not a language the runner supports (${Object.keys(LANGS).join(', ')}) or is the source language`, path: ['translations', lang] }); continue; }
    const unknown = Object.keys(t.texts).filter((k) => !keys.has(k));
    if (unknown.length) ctx.addIssue({ code: 'custom', message: `translation keys that match no text of the study: ${unknown.slice(0, 8).join(', ')}`, path: ['translations', lang] });
  }
  if (new Set(s.launch_checklist.map((i) => i.id)).size !== s.launch_checklist.length) ctx.addIssue({ code: 'custom', message: 'checklist ids must be unique', path: ['launch_checklist'] });
});

type Languages = { code: string; complete: boolean; missing: number }[];
type ImportResult = { status: 'created' | 'updated'; id: string; slug: string; title: string; languages: Languages }
  | { status: 'exists'; id: string; slug: string; title: string; studyStatus: string }
  | { status: 'refused'; id: string; slug: string; title: string; studyStatus: string; responses: number; reason: string };

/**
 * Creates the study in `file` (a path, or an already-parsed object) as a draft. Idempotent by slug: an existing study
 * is left as it is, unless `updateDraft` is set. Then the existing study is REPLACED by the file, but only while it is
 * still a draft with no responses at all (pilot or real); anything else is refused and nothing is changed. The
 * replacement covers every field the file holds (texts, design, translations, launch checklist reset to not done);
 * edits made in the admin panel to that draft are lost, which the history records.
 */
export async function importStudy(db: Db, file: string | unknown, { by, updateDraft = false }: { by: string; updateDraft?: boolean }): Promise<ImportResult> {
  const raw = typeof file === 'string' ? JSON.parse(fs.readFileSync(file, 'utf8')) : file;
  const parsed = studyFileSchema.safeParse(raw);
  if (!parsed.success) throw new Error('The study file is not valid: ' + parsed.error.issues.slice(0, 8).map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
  const s = parsed.data;
  const { rows } = await db.query<{ id: string }>(`INSERT INTO experiments (slug, title, scientific_title, language, summary, eligibility, duration_text, minutes, target_n, jurisdictions,
      question, hypotheses, analysis_plan, consent_text, thanks_text, launch_checklist, design, created_by, translations, status)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17::jsonb,$18,$19::jsonb,'draft') ON CONFLICT (slug) DO NOTHING RETURNING id`,
    [s.slug, s.title, s.scientific_title, s.language, s.summary, s.eligibility, s.duration_text, s.minutes, s.target_n, s.jurisdictions, s.question, s.hypotheses, s.analysis_plan,
      s.consent_text, s.thanks_text, JSON.stringify(s.launch_checklist.map((i) => ({ ...i, done: false, by: null, at: null }))), JSON.stringify(s.design), by, JSON.stringify(s.translations)]);
  const languages = () => languageStatus(s as never).map((l) => ({ code: l.code, complete: l.complete, missing: l.missing.length }));
  if (!rows[0]) {
    const e = (await db.query<{ id: string; title: string; status: string }>('SELECT id, title, status FROM experiments WHERE slug = $1', [s.slug])).rows[0]!;
    if (!updateDraft) return { status: 'exists', id: e.id, slug: s.slug, title: e.title, studyStatus: e.status };
    const responses = (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM experiment_responses WHERE experiment_id = $1', [e.id])).rows[0]!.n;
    const refuse = (reason: string) => ({ status: 'refused' as const, id: e.id, slug: s.slug, title: e.title, studyStatus: e.status, responses, reason });
    if (e.status !== 'draft') return refuse(`it is no longer a draft (status ${e.status}); a study that has been submitted, approved or launched is never replaced`);
    if (responses) return refuse(`it already has ${responses} response(s)`);
    // The same conditions again inside the UPDATE, so a study that changed in the meantime is not replaced.
    const done = await db.query(`UPDATE experiments SET title = $2, scientific_title = $3, language = $4, summary = $5, eligibility = $6, duration_text = $7, minutes = $8, target_n = $9, jurisdictions = $10,
        question = $11, hypotheses = $12, analysis_plan = $13, consent_text = $14, thanks_text = $15, launch_checklist = $16::jsonb, design = $17::jsonb, translations = $18::jsonb, updated_at = now()
      WHERE id = $1 AND status = 'draft' AND NOT EXISTS (SELECT 1 FROM experiment_responses r WHERE r.experiment_id = $1) RETURNING id`,
      [e.id, s.title, s.scientific_title, s.language, s.summary, s.eligibility, s.duration_text, s.minutes, s.target_n, s.jurisdictions, s.question, s.hypotheses, s.analysis_plan,
        s.consent_text, s.thanks_text, JSON.stringify(s.launch_checklist.map((i) => ({ ...i, done: false, by: null, at: null }))), JSON.stringify(s.design), JSON.stringify(s.translations)]);
    if (!done.rows.length) return refuse('it changed while it was being replaced; nothing was changed');
    await db.query('INSERT INTO experiment_events (experiment_id, actor, action, note) VALUES ($1,$2,$3,$4)', [e.id, by, 'note', 'Draft replaced from the study file (npm run lab:import-study -- --update-draft). Earlier edits to this draft were replaced.']);
    return { status: 'updated', id: e.id, slug: s.slug, title: s.title, languages: languages() };
  }
  await db.query('INSERT INTO experiment_events (experiment_id, actor, action, note) VALUES ($1,$2,$3,$4)', [rows[0].id, by, 'created', 'Imported from a study file as a draft (protocol version 1). Not launched.']);
  return { status: 'created', id: rows[0].id, slug: s.slug, title: s.title, languages: languages() };
}
