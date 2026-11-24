// Research → Experiments. Mounted at /admin/api/experiments (roles: admin, analyst).
//
// Lifecycle, matching the Research method on the website (Question → Method → Evidence → Publish):
//   draft ──submit──▶ review ──approve (another person)──▶ approved ──launch──▶ live ⇄ paused ──▶ closed
//                       └──return with a note──▶ draft
// Approval fixes the protocol: a SHA-256 fingerprint of the question, hypotheses, analysis plan, target sample,
// consent text and the full design is stored, and nothing in it can be edited afterwards. To change a study
// after approval, duplicate it into a new draft.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { workbook, XLSX } from './excel.js';
import { audit, type AdminEnv } from './auth.js';
import crypto from 'node:crypto';
import { designSchema, protocolHash, questionsFor, normalise, PROFILE, type Design } from '../experiments/design.js';
import { analyse, keyFindings } from '../experiments/stats.js';
import { queueInvitation } from '../experiments/invitations.js';
import { loadPrompt } from '../ai/llm.js';
import { TEMPLATES } from '../experiments/templates.js';
import { funnelScreens } from '../experiments/funnel.js';
import { codebookRows } from '../experiments/codebook.js';
import { ARM2_SPEC_MODELS, Arm2Refused, arm2Estimate, arm2Progress, arm2Prompts, arm2Rows, arm2Settings, arm2SettingsSchema, inboxQuestion, runArm2, summariseArm2 } from '../experiments/arm2.js';
import type { Prices } from '../ai/llm.js';
import { median } from '../experiments/stats.js';
import { LANGS, UNREVIEWED, NOT_REVIEWED, builtInInterface, isLang, langName, flagStale, languageStatus, textItems, type Translations } from '../experiments/i18n.js';
import { labGatesAdmin, gateState, launchRefusal, ethicsWarning } from './lab-gates.js';
import { labLanguagesAdmin } from './lab-languages.js';
import { interfaceStates, withInterfaces } from '../experiments/interface-store.js';
import { EXPORT_FILES, dataFiles, packageFiles, replicationZip, sha256Hex, type PackageInput } from '../experiments/research-export.js';

/** Recruitment links: each gets its own code, so you can see which channel brought respondents. */
const SOURCES: [string, string][] = [['newsletter', 'aipolicy Monthly (newsletter)'], ['app', 'aipolicy app'], ['social', 'Social media'], ['partner', 'Partner organisation'], ['press', 'Press and media'], ['qr', 'Printed QR code']];

const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'experiment';

const editSchema = z.object({
  title: z.string().trim().min(3).max(140),
  summary: z.string().trim().max(800),
  question: z.string().trim().max(1500),
  hypotheses: z.string().trim().max(3000),
  analysis_plan: z.string().trim().max(4000),
  target_n: z.number().int().min(10).max(100_000),
  minutes: z.number().int().min(1).max(60),
  jurisdictions: z.array(z.string().trim().min(1).max(40)).max(40),
  consent_text: z.string().trim().max(4000),
  thanks_text: z.string().trim().max(4000),
  design: designSchema,
}).partial().strict();

/** What must be filled in before a study can go to review. Plain-language, shown in the panel. */
function missing(e: any): string[] {
  const out: string[] = [];
  if (!e.summary) out.push('A public description for respondents');
  if (!e.question) out.push('The research question');
  if (!e.hypotheses) out.push('Hypotheses');
  if (!e.analysis_plan) out.push('The analysis plan');
  if (!e.consent_text) out.push('Consent text');
  const d = normalise(e.design);
  if (!d.questions.some((q) => q.type !== 'info')) out.push('At least one question');
  for (const c of d.conditions) if (!questionsFor(d, c.id).length) out.push(`Questions for version “${c.name}”`);
  return out;
}

/** The plan around a study: not part of the pre-registered protocol, so it can be changed at any time (each change is logged). */
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => !Number.isNaN(Date.parse(d)), 'not a date').nullable();
const planSchema = z.object({
  scientific_title: z.string().trim().max(300),
  eligibility: z.string().trim().max(300),
  duration_text: z.string().trim().max(60),
  planned_soft_on: day, planned_full_on: day, planned_close_on: day,
  announce_upcoming: z.boolean(),
}).partial().strict();
const PLAN_LABEL: Record<string, string> = { scientific_title: 'scientific title', eligibility: 'who can take part', duration_text: 'duration shown', planned_soft_on: 'planned soft launch', planned_full_on: 'planned full launch', planned_close_on: 'planned close', announce_upcoming: 'announce as upcoming' };
type ChecklistItem = { id: string; text: string; done: boolean; by: string | null; at: string | null };
const checklist = (e: any): ChecklistItem[] => (Array.isArray(e.launch_checklist) ? e.launch_checklist : []);

const VERB: Record<string, string> = {
  reopen: 'reopened an experiment',
  submit: 'sent an experiment for review', return: 'returned an experiment for changes', approve: 'approved an experiment (protocol locked)',
  launch: 'launched an experiment', pause: 'paused an experiment', close: 'closed an experiment',
};

export function experimentsAdmin(deps: Deps) {
  const { db, cfg } = deps;
  const app = new Hono<AdminEnv>();
  const log = (id: string, actor: string, action: string, note?: string | null) =>
    db.query('INSERT INTO experiment_events (experiment_id, actor, action, note) VALUES ($1,$2,$3,$4)', [id, actor, action, note ?? null]);
  // The row with the interface translations attached: languageStatus() needs them for languages without built-in runner strings.
  const load = async (id: string) => withInterfaces(db, /^[0-9a-f-]{36}$/i.test(id) ? (await db.query<any>(`SELECT *, planned_soft_on::text AS planned_soft_on, planned_full_on::text AS planned_full_on, planned_close_on::text AS planned_close_on FROM experiments WHERE id = $1`, [id])).rows[0] ?? null : null);
  const out = (e: any) => ({
    ...e, created_at: iso(e.created_at), updated_at: iso(e.updated_at), approved_at: iso(e.approved_at), launched_at: iso(e.launched_at), closed_at: iso(e.closed_at), soft_launched_at: iso(e.soft_launched_at), full_launched_at: iso(e.full_launched_at), results_published_at: iso(e.results_published_at),
  });

  // Lifecycle gates (M7.1): settings, ethics records and documents, second review, archive. Before '/:id' on purpose.
  app.route('/', labGatesAdmin(deps, load, log));
  // Open-ended languages: adding a language to a study, the runner's interface translations.
  app.route('/', labLanguagesAdmin(deps, load, log));

  app.get('/', async (c) => {
    const { rows } = await db.query<any>(`SELECT e.id, e.slug, e.archived_at, e.title, e.status, e.target_n, e.minutes, e.created_by, e.updated_at, e.launched_at, e.closed_at,
        coalesce(e.design->>'format', 'survey') AS format, e.results_public, e.phase, e.protocol_version,
        e.planned_soft_on::text AS planned_soft_on, e.planned_full_on::text AS planned_full_on, e.planned_close_on::text AS planned_close_on, e.announce_upcoming, (e.design->'settings'->>'autoClose' = 'false') AS at_least,
        jsonb_array_length(e.design->'questions') AS questions, jsonb_array_length(e.design->'conditions') AS versions,
        (SELECT count(*)::int FROM experiment_responses r WHERE r.experiment_id = e.id AND NOT r.pilot) AS responses,
        (SELECT count(*)::int FROM experiment_responses r WHERE r.experiment_id = e.id AND r.pilot) AS pilot,
        (SELECT count(*)::int FROM experiment_responses r WHERE r.experiment_id = e.id AND cardinality(r.quality) > 0) AS flagged,
        (SELECT coalesce(sum(n), 0)::int FROM experiment_starts s WHERE s.experiment_id = e.id) AS starts,
        (SELECT count(*)::int FROM experiment_responses r WHERE r.experiment_id = e.id AND r.submitted_on > current_date - 7) AS last7
      FROM experiments e ORDER BY CASE e.status WHEN 'live' THEN 0 WHEN 'review' THEN 1 WHEN 'approved' THEN 2 WHEN 'paused' THEN 3 WHEN 'draft' THEN 4 ELSE 5 END, e.updated_at DESC`);
    // The lifecycle stage of each study (derived; see experiments/lifecycle.ts).
    const interfaces = await interfaceStates(db);
    const full = new Map((await db.query<any>('SELECT * FROM experiments')).rows.map((x) => [x.id, { ...x, interfaces }]));
    const stage = new Map<string, string>(), awaiting = new Set<string>();
    for (const r of rows) if (full.has(r.id)) { const g = await gateState(db, full.get(r.id)); stage.set(r.id, g.stage); if (g.awaitingOwnerEthics) awaiting.add(r.id); }
    return c.json({ items: rows.map((r) => ({ ...out(r), archived_at: iso(r.archived_at), lifecycle: stage.get(r.id) ?? null, awaiting_owner_ethics: awaiting.has(r.id) })) });
  });

  app.post('/', async (c) => {
    const body = z.object({ title: z.string().trim().min(3).max(140), template: z.string().max(40).optional(), format: z.enum(['survey', 'experiment', 'conjoint', 'cards', 'poll', 'mixed']).optional() }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: ['title'] }, 400);
    const t = body.data.template ? TEMPLATES.find((x) => x.key === body.data.template) : null;
    if (body.data.template && !t) return c.json({ error: 'invalid', fields: ['template'] }, 400);
    const s = c.get('staff');
    const base = slugify(body.data.title);
    const f = t?.fields, t0Title = t?.fields.title;
    const design = f?.design ?? { format: body.data.format ?? 'survey', settings: { profile: false, showResults: true }, conditions: [{ id: 'a', name: 'Version A', intro: '' }], questions: [] };
    for (let i = 0; i < 50; i++) {
      const slug = i ? `${base}-${i + 1}` : base;
      const { rows } = await db.query<{ id: string }>(`INSERT INTO experiments (slug, title, created_by, summary, question, hypotheses, analysis_plan, target_n, minutes, consent_text, thanks_text, design,
          scientific_title, eligibility, duration_text, language, jurisdictions, launch_checklist, translations)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14,$15,$16,$17,$18::jsonb,$19::jsonb) ON CONFLICT (slug) DO NOTHING RETURNING id`,
        [slug, body.data.title, s.name, f?.summary ?? '', f?.question ?? '', f?.hypotheses ?? '', f?.analysis_plan ?? '', f?.target_n ?? 300, f?.minutes ?? 5, f?.consent_text ?? '', f?.thanks_text ?? '', JSON.stringify(design),
          f?.scientific_title ?? '', f?.eligibility ?? '', f?.duration_text ?? '', f?.language ?? 'en', f?.jurisdictions ?? [], JSON.stringify((f?.launch_checklist ?? []).map((i) => ({ ...i, done: false, by: null, at: null }))),
          // A template's translations belong to its own title; a study created under another title starts with that title untranslated.
          JSON.stringify(Object.fromEntries(Object.entries(f?.translations ?? {}).map(([l, t]) => [l, { review: t.review || UNREVIEWED, offer: t.offer !== false, texts: Object.fromEntries(Object.entries(t.texts).filter(([k]) => k !== 'title' || body.data.title === t0Title)) }])))]);
      if (rows[0]) {
        await log(rows[0].id, s.name, 'created');
        await audit(deps, s, 'created an experiment', body.data.title);
        return c.json({ id: rows[0].id }, 201);
      }
    }
    return c.json({ error: 'exists' }, 409);
  });

  /** Ready-made studies to start from. */
  app.get('/templates', (c) => c.json({ items: TEMPLATES.map((t) => ({ key: t.key, name: t.name, format: t.format, blurb: t.blurb, minutes: t.fields.minutes, target_n: t.fields.target_n,
    questions: t.fields.design.questions.length, versions: t.fields.design.conditions.length })) }));

  app.get('/:id', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const events = (await db.query<any>('SELECT actor, action, note, at FROM experiment_events WHERE experiment_id = $1 ORDER BY at DESC, id DESC', [e.id])).rows;
    const counts = (await db.query<{ condition: string; n: number }>('SELECT condition, count(*)::int AS n FROM experiment_responses WHERE experiment_id = $1 GROUP BY condition', [e.id])).rows;
    const amendments = (await db.query<any>('SELECT version, reason, changed, amended_by, at FROM experiment_amendments WHERE experiment_id = $1 ORDER BY version', [e.id])).rows.map((a) => ({ ...a, at: iso(a.at) }));
    const invitation = (await db.query<any>('SELECT status, recipients, failures, created_by, created_at, finished_at FROM experiment_invitations WHERE experiment_id = $1', [e.id])).rows[0] ?? null;
    const audience = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM subscriptions WHERE status = 'confirmed' AND study_invites`)).rows[0]!.n;
    const pilot = (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM experiment_responses WHERE experiment_id = $1 AND pilot', [e.id])).rows[0]!.n;
    const gs = await gateState(db, e);
    const lifecycle = { stage: gs.stage, steps: gs.steps, settings: gs.settings, ethicsOk: gs.ethicsOk, currentEthics: gs.currentEthics, awaitingOwnerEthics: gs.awaitingOwnerEthics, secondReview: gs.secondReview, unreviewedLanguages: gs.unreviewedLanguages,
      warning: ethicsWarning(gs), refusals: { soft: launchRefusal(gs, 'soft'), full: launchRefusal(gs, 'full'), goFull: launchRefusal(gs, 'go-full') } };
    return c.json({ ...out(e), archived_at: iso(e.archived_at), lifecycle, missing: missing(e), events: events.map((x) => ({ ...x, at: iso(x.at) })), responsesByVersion: Object.fromEntries(counts.map((r) => [r.condition, r.n])),
      declined: (await db.query<{ n: number }>('SELECT coalesce(sum(declined), 0)::int AS n FROM experiment_starts WHERE experiment_id = $1', [e.id])).rows[0]!.n,
      languages: languageStatus(e), translations: undefined, atLeast: normalise(e.design).settings.autoClose === false,
      publicUrl: `${cfg.publicSiteUrl.replace(/\/$/, '')}/experiments/?s=${e.slug}`, researchUrl: `${cfg.publicSiteUrl.replace(/\/$/, '')}/research/#experiments`,
      amendments, invitation: invitation && { ...invitation, created_at: iso(invitation.created_at), finished_at: iso(invitation.finished_at) }, inviteAudience: audience, pilotResponses: pilot,
      fingerprintOk: e.prereg_hash ? e.prereg_hash === protocolHash(e) : null });
  });

  app.put('/:id', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    // An admin has full freedom at every status. Others may only edit drafts (and amend, with a reason, after approval).
    const st = c.get('staff'), admin = st.role === 'admin';
    if (e.status !== 'draft' && !admin) return c.json({ error: 'draft_locked' }, 409);
    const body = editSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')), messages: body.error.issues.slice(0, 5).map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
    const d = { ...body.data } as Record<string, unknown>;
    if (!['draft', 'review'].includes(e.status)) {
      // After approval nothing is blocked, and nothing is lost: the save is recorded as an amendment (new protocol version).
      const changed = Object.keys(d).filter((k) => JSON.stringify(d[k]) !== JSON.stringify(e[k]));
      if (!changed.length) return c.json({ ok: true, changed: [] });
      if (d.design) { const clash = await typeClash(e, d.design); if (clash.length) return c.json({ error: 'type_changed', questions: clash, message: `These questions already have answers and cannot change type (delete them and add new ones instead): ${clash.join(', ')}` }, 409); }
      const responses = (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM experiment_responses WHERE experiment_id = $1', [e.id])).rows[0]!.n;
      const a = await saveAmendment(e, d, changed, `Edited by ${st.name} (admin)`, st);
      return c.json({ ok: true, amended: true, version: a.version, changed, measuredChange: responses > 0 && changed.includes('design') && measured(e, a.next) });
    }
    const cols = Object.keys(d);
    if (!cols.length) return c.json({ ok: true });
    const sets = cols.map((k, i) => `${k} = $${i + 2}${k === 'design' ? '::jsonb' : ''}`);
    await db.query(`UPDATE experiments SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, [e.id, ...cols.map((k) => (k === 'design' ? JSON.stringify(d[k]) : d[k]))]);
    const stale = await markStale(e, { ...e, ...d });
    return c.json({ ok: true, translationsToCheck: stale });
  });

  const PROTOCOL = ['title', 'summary', 'question', 'hypotheses', 'analysis_plan', 'target_n', 'minutes', 'jurisdictions', 'consent_text', 'thanks_text', 'design'] as const;
  /** What changed, in words: every changed text with its wording before and after (for the History). */
  function describeChanges(before: any, after: any, cols: string[]): string {
    const cut = (x: unknown) => { const t = String(x ?? ''); return t.length > 160 ? `${t.slice(0, 157)}…` : t; };
    const lines: string[] = [];
    for (const k of cols.filter((c) => !['design', 'title', 'summary', 'consent_text', 'thanks_text'].includes(c))) lines.push(`${k}: “${cut(Array.isArray(before[k]) ? before[k].join(', ') : before[k])}” → “${cut(Array.isArray(after[k]) ? after[k].join(', ') : after[k])}”`);
    const was = new Map(textItems(before).map((i) => [i.key, i.source])), now = new Map(textItems(after).map((i) => [i.key, i.source]));
    for (const [k, v] of now) if (!was.has(k)) lines.push(`added ${k}: “${cut(v)}”`); else if (was.get(k) !== v) lines.push(`${k}: “${cut(was.get(k))}” → “${cut(v)}”`);
    for (const [k, v] of was) if (!now.has(k)) lines.push(`removed ${k}: “${cut(v)}”`);
    if (cols.includes('design') && !lines.some((l) => l.includes('q.') || l.includes('section.') || l.includes('consent.'))) lines.push('design: settings, logic or structure changed (no wording)');
    return lines.slice(0, 40).join('\n').slice(0, 6000);
  }
  /** Does the change touch what respondents are asked (wording, options, scale points, features and levels)? */
  const measured = (before: any, after: any) => JSON.stringify(normalise(before.design).questions) !== JSON.stringify(normalise(after.design).questions) || JSON.stringify(normalise(before.design).conditions) !== JSON.stringify(normalise(after.design).conditions);

  /** Saves a change to an approved (or fielded) study as a new protocol version: fingerprint recomputed, the previous protocol and fingerprint kept. */
  async function saveAmendment(e: any, ch: Record<string, unknown>, cols: string[], reason: string, s: { id: string; name: string }) {
    const previous = { ...Object.fromEntries(PROTOCOL.map((k) => [k, e[k]])), prereg_hash: e.prereg_hash ?? null };
    const next = { ...e, ...ch };
    const hash = protocolHash(next);
    const version = e.protocol_version + 1;
    const sets = cols.map((k, i) => `${k} = $${i + 2}${k === 'design' ? '::jsonb' : ''}`);
    await db.query(`UPDATE experiments SET ${sets.join(', ')}, protocol_version = ${version}, prereg_hash = CASE WHEN prereg_hash IS NULL THEN NULL ELSE '${hash}' END, updated_at = now() WHERE id = $1`,
      [e.id, ...cols.map((k) => (k === 'design' ? JSON.stringify(ch[k]) : ch[k]))]);
    await db.query(`INSERT INTO experiment_amendments (experiment_id, version, reason, fingerprint, previous, changed, amended_by) VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7)`,
      [e.id, version, reason, hash, JSON.stringify(previous), cols, s.name]);
    await markStale(e, next);
    await log(e.id, s.name, 'amend', `Version ${version}: ${reason}\n${describeChanges(e, next, cols)}${e.prereg_hash ? `\nFingerprint ${String(e.prereg_hash).slice(0, 16)}… → ${hash.slice(0, 16)}…` : ''}`);
    await audit(deps, s, 'amended an experiment', e.title, { version, changed: cols });
    return { version, hash, next };
  }
  /** Question ids that already have answers must keep their type, or old answers could no longer be read. Everything else may change. */
  async function typeClash(e: any, design: unknown): Promise<string[]> {
    const has = (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM experiment_responses WHERE experiment_id = $1', [e.id])).rows[0]!.n;
    if (!has) return [];
    const after = normalise(design);
    return normalise(e.design).questions.filter((q) => after.questions.some((x) => x.id === q.id && x.type !== q.type)).map((q) => q.id);
  }

  /** When a source text changes, its translations are flagged "source changed — check translation" (they are kept, not removed). */
  async function markStale(before: any, after: any): Promise<string[]> {
    const { translations, flagged } = flagStale(before, { ...after, translations: before.translations });
    if (flagged.length && Object.keys(translations).length) await db.query('UPDATE experiments SET translations = $2::jsonb WHERE id = $1', [before.id, JSON.stringify(translations)]);
    return flagged;
  }

  // ------------------------------------------------------------ languages
  /** One language for the editor: every respondent-facing text with its source, its translation and whether the source changed since. */
  app.get('/:id/translations/:lang', async (c) => {
    const e = await load(c.req.param('id')); const lang = c.req.param('lang');
    if (!e || !isLang(lang) || lang === e.language) return c.json({ error: 'not_found' }, 404);
    const t = (e.translations as Translations)[lang];
    const stale = new Set(t?.stale ?? []);
    return c.json({ language: lang, name: LANGS[lang], status: languageStatus(e).find((l) => l.code === lang) ?? null,
      items: textItems(e).map((i) => ({ ...i, text: t?.texts?.[i.key] ?? '', stale: stale.has(i.key) })) });
  });
  /** Saves translated texts (only the keys sent). Saving a text clears its "source changed" flag. Allowed until the study is closed; logged. */
  app.put('/:id/translations/:lang', async (c) => {
    const e = await load(c.req.param('id')); const lang = c.req.param('lang');
    if (!e || !isLang(lang) || lang === e.language) return c.json({ error: 'not_found' }, 404);
    if (e.status === 'closed' && c.get('staff').role !== 'admin') return c.json({ error: 'wrong_status', status: e.status }, 409);
    const body = z.object({ texts: z.record(z.string().max(80), z.string().max(4000)) }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const keys = new Set(textItems(e).map((i) => i.key)), unknown = Object.keys(body.data.texts).filter((k) => !keys.has(k));
    if (unknown.length) return c.json({ error: 'invalid', fields: unknown.slice(0, 10), message: 'Unknown text keys' }, 400);
    const all = (e.translations ?? {}) as Translations;
    // A language the runner has no built-in strings for starts switched off and unreviewed (typed by hand, never machine-translated).
    const t = all[lang] ?? (builtInInterface(lang) ? { review: UNREVIEWED, offer: true, texts: {}, stale: [] } : { review: NOT_REVIEWED, offer: false, texts: {}, stale: [] });
    const changed = Object.keys(body.data.texts).filter((k) => (t.texts[k] ?? '') !== body.data.texts[k]!.trim());
    for (const k of Object.keys(body.data.texts)) { t.texts[k] = body.data.texts[k]!.trim(); if (!t.texts[k]) delete t.texts[k]; }
    t.stale = (t.stale ?? []).filter((k) => !(k in body.data.texts));
    const s = c.get('staff');
    // A reviewed language that is edited by hand stays reviewed only if the reviewer says so again.
    if (changed.length && t.review === 'reviewed') Object.assign(t, { review: `edited after review by ${t.reviewed_by ?? 'a reviewer'}; not re-reviewed`, reviewed_by: null, reviewed_at: null });
    all[lang] = t;
    await db.query('UPDATE experiments SET translations = $2::jsonb, updated_at = now() WHERE id = $1', [e.id, JSON.stringify(all)]);
    if (changed.length) { await log(e.id, s.name, 'translation', `${LANGS[lang]}: ${changed.length} ${changed.length === 1 ? 'text' : 'texts'} changed (${changed.slice(0, 6).join(', ')}${changed.length > 6 ? ', …' : ''})`); await audit(deps, s, 'edited a study translation', `${e.title} · ${LANGS[lang]}`, { changed: changed.length }); }
    return c.json({ ok: true, changed, status: languageStatus({ ...e, translations: all }).find((l) => l.code === lang) });
  });
  /** The owner's switches per language: offer it to respondents; mark it as reviewed (recorded with name and date). */
  app.post('/:id/languages/:lang', async (c) => {
    const e = await load(c.req.param('id')); const lang = c.req.param('lang');
    if (!e || !isLang(lang) || lang === e.language) return c.json({ error: 'not_found' }, 404);
    const body = z.object({ offer: z.boolean().optional(), reviewed: z.boolean().optional() }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const all = (e.translations ?? {}) as Translations, t = all[lang];
    if (!t) return c.json({ error: 'not_found' }, 404);
    const s = c.get('staff');
    if (body.data.offer !== undefined && body.data.offer !== (t.offer !== false)) { t.offer = body.data.offer; await log(e.id, s.name, 'language', `${LANGS[lang]}: ${t.offer ? 'offered to respondents' : 'no longer offered to respondents'}`); }
    if (body.data.reviewed !== undefined) {
      if (body.data.reviewed && !languageStatus(e).find((l) => l.code === lang)?.complete) return c.json({ error: 'incomplete' }, 409);
      Object.assign(t, body.data.reviewed ? { review: 'reviewed', reviewed_by: s.name, reviewed_at: new Date().toISOString() } : { review: UNREVIEWED, reviewed_by: null, reviewed_at: null });
      await log(e.id, s.name, 'language', `${LANGS[lang]}: ${body.data.reviewed ? `marked as reviewed by ${s.name}` : 'review mark withdrawn'}`);
    }
    await db.query('UPDATE experiments SET translations = $2::jsonb, updated_at = now() WHERE id = $1', [e.id, JSON.stringify(all)]);
    await audit(deps, s, 'changed a study language', `${e.title} · ${LANGS[lang]}`);
    return c.json({ ok: true, languages: languageStatus({ ...e, translations: all }) });
  });

  /** The plan: planned dates (plans only — nothing launches by itself), who can take part, and whether to announce it as upcoming. */
  app.put('/:id/plan', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    if (e.status === 'closed' && c.get('staff').role !== 'admin') return c.json({ error: 'wrong_status', status: e.status }, 409);
    const body = planSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')) }, 400);
    const d = body.data as Record<string, unknown>;
    const next = { ...e, ...d };
    const order = [next.planned_soft_on, next.planned_full_on, next.planned_close_on].filter(Boolean) as string[];
    if (order.some((x, i) => i > 0 && x < order[i - 1]!)) return c.json({ error: 'invalid', fields: ['planned_dates'], message: 'The planned dates must be in order: soft launch, full launch, close.' }, 400);
    const cols = Object.keys(d).filter((k) => (d[k] ?? null) !== (e[k] ?? null));
    if (!cols.length) return c.json({ ok: true, changed: [] });
    await db.query(`UPDATE experiments SET ${cols.map((k, i) => `${k} = $${i + 2}`).join(', ')}, updated_at = now() WHERE id = $1`, [e.id, ...cols.map((k) => d[k])]);
    const s = c.get('staff');
    await log(e.id, s.name, 'plan', `Changed: ${cols.map((k) => `${PLAN_LABEL[k]}${typeof d[k] === 'boolean' ? (d[k] ? ' (on)' : ' (off)') : k.startsWith('planned') ? ` → ${d[k] ?? 'not set'}` : ''}`).join('; ')}`);
    await audit(deps, s, 'changed the plan of an experiment', e.title, { changed: cols });
    return c.json({ ok: true, changed: cols });
  });

  /** Ticks (or unticks) one item of the owner's launch checklist. Who ticked it and when is recorded. */
  app.post('/:id/checklist', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const body = z.object({ id: z.string().max(30), done: z.boolean() }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const items = checklist(e), it = items.find((x) => x.id === body.data.id);
    if (!it) return c.json({ error: 'not_found' }, 404);
    const s = c.get('staff');
    Object.assign(it, { done: body.data.done, by: body.data.done ? s.name : null, at: body.data.done ? new Date().toISOString() : null });
    await db.query('UPDATE experiments SET launch_checklist = $2::jsonb, updated_at = now() WHERE id = $1', [e.id, JSON.stringify(items)]);
    await log(e.id, s.name, 'checklist', `${body.data.done ? 'Confirmed' : 'Withdrew the confirmation'}: ${it.text.slice(0, 160)}`);
    return c.json({ ok: true, items });
  });

  /** Pre-launch checks: what the platform can verify by itself, and what only the owner can confirm. */
  app.get('/:id/checks', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const items: { id: string; level: 'ok' | 'todo' | 'warn' | 'info'; text: string; hint?: string }[] = [];
    const add = (id: string, okay: boolean, text: string, hint?: string, level: 'todo' | 'warn' = 'todo') => items.push({ id, level: okay ? 'ok' : level, text, ...(okay ? {} : { hint }) });
    const parsed = designSchema.safeParse(e.design);
    add('design', parsed.success, 'The study design is complete and consistent', parsed.success ? undefined : parsed.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
    const d = normalise(e.design);
    for (const m of missing(e)) add(`missing:${m}`, false, `Missing: ${m}`, 'Fill it in on the Protocol tab.');
    if (!missing(e).length) add('complete', true, 'Description, consent text, research question, hypotheses and analysis plan are filled in');
    add('consent', !!d.settings.consent, 'The consent screen offers an explicit choice (agree / do not agree)', 'Without it there is a single “I agree” button. Set the two labels on the Protocol tab.', 'warn');
    const cj = d.questions.filter((q) => q.type === 'conjoint');
    for (const q of cj) items.push({ id: `conjoint:${q.id}`, level: 'info', text: `Choice game “${q.id}”: ${q.attributes!.length} features (${q.attributes!.map((a) => a.levels.length).join(' × ')} levels), ${q.tasks} choices per person; levels drawn independently with equal probability; feature order ${q.randomizeAttributes ? 'drawn once per person and kept' : 'fixed'}; what was shown is stored with every choice` });
    for (const q of d.questions.filter((x) => x.type === 'inbox')) { const x = q.inbox!;
      items.push({ id: `inbox:${q.id}`, level: 'info', text: `Inbox task “${q.id}”: ${x.cases.length} cases (${x.cases.filter((k) => k.truth === 'approve').length} eligible, ${x.cases.filter((k) => k.truth === 'deny').length} ineligible) in random order; ${x.profiles.length} profiles assigned without replacement${x.support ? `; decision support in ${Object.keys(x.support.versions).length} of ${d.conditions.length} versions, deliberately wrong in ${x.support.incorrect} of ${x.cases.length} cases${x.support.stratifyBy ? `, spread evenly over ${x.support.stratifyBy}` : ''}` : ''}; time per case measured by the server; the browser never receives the ground truth` });
      if (x.draftNote) items.push({ id: `drafted:${q.id}`, level: 'warn', text: `Drafted content to be approved by the research team: ${x.draftNote}`, hint: 'Edit it on the Design tab; tick the matching confirmation when the team has approved it.' }); }
    for (const q of d.questions.filter((x) => x.gate)) items.push({ id: `gate:${q.id}`, level: 'info', text: `Screening gate on “${q.id}”: the study ends for ${q.gate!.codes.map((c) => `“${q.options!.find((o) => o.code === c)?.label ?? c}”`).join(' / ')}${d.settings.gates === false ? ' — SWITCHED OFF: everyone continues' : ''}. Previews go past the gates.` });
    if (d.conditions.length > 1) items.push({ id: 'allocation', level: 'info', text: `${d.conditions.length} versions (${d.conditions.map((v) => v.label ?? v.name).join(', ')}), assigned by the server ${d.settings.allocation === 'simple' ? 'with equal probability, independently for each respondent' : 'to the version with the fewest answers (balanced)'}.` });
    const cond = d.questions.filter((q) => q.showIf);
    if (cond.length) items.push({ id: 'logic', level: 'info', text: `Conditional questions: ${cond.map((q) => `“${q.id}” only if “${q.showIf!.question}” is ${q.showIf!.codes?.join(' or ') ?? 'in range'}`).join('; ')}` });
    items.push({ id: 'language', level: 'info', text: `Source language: ${langName(e.language)}. Offered to respondents: ${languageStatus(e).filter((l) => l.offered).map((l) => l.name).join(', ')}. Answers are stored as the same codes in every language.` });
    for (const l of languageStatus(e).filter((x) => !x.source)) {
      if (l.offer && !l.complete) items.push({ id: `lang:${l.code}`, level: 'warn', text: `${l.name} is switched on but not complete (${l.missing.length} ${l.missing.length === 1 ? 'text' : 'texts'} missing): it is NOT offered to respondents`, hint: 'Complete it with the language switcher on the Protocol and Design tabs.' });
      else if (l.offer && !l.interface.complete) items.push({ id: `lang:${l.code}`, level: 'warn', text: `${l.name} is switched on but its interface strings are not complete (${l.missingInterface.length} missing): it is NOT offered to respondents`, hint: 'Translate the runner’s interface strings for this language in the Languages panel (Interface translation).' });
      else if (l.offered && !l.reviewed) items.push({ id: `lang:${l.code}`, level: 'warn', text: `${l.name} is offered to respondents but not reviewed (${l.review})`, hint: 'Forward–back translation or review by a native-speaking researcher is standard before cross-country fielding. Mark it as reviewed, or switch it off, on the Launch plan tab.' });
      else if (l.offered) items.push({ id: `lang:${l.code}`, level: 'ok', text: `${l.name}: complete, reviewed by ${l.reviewed_by}` });
      if (l.offered && l.stale.length) items.push({ id: `lang-stale:${l.code}`, level: 'warn', text: `${l.name}: the source text of ${l.stale.length} ${l.stale.length === 1 ? 'item' : 'items'} changed after translation`, hint: 'Check those translations (they are marked in the editor).' });
    }
    if (d.settings.autoClose === false) items.push({ id: 'target', level: 'info', text: `Target: at least ${e.target_n.toLocaleString('en')} responses. The study does not close by itself when the target is reached — you close it.` });
    add('eligibility', !!e.eligibility, 'Who can take part is stated', 'Add it under Plan.', 'warn');
    add('preview', !!e.preview_key, 'A preview link exists (so the study has been tried as a respondent sees it)', 'Create one on the Preview & share tab and go through the whole study on a computer and a phone.', 'warn');
    add('dates', !!(e.planned_soft_on && e.planned_full_on), 'Planned soft-launch and full-launch dates are set', 'Set them under Plan. They are plans only: nothing launches by itself.', 'warn');
    const list = checklist(e);
    for (const it of list) items.push({ id: `owner:${it.id}`, level: it.done ? 'ok' : 'todo', text: it.text, ...(it.done ? { hint: `Confirmed by ${it.by} on ${String(it.at).slice(0, 10)}` } : { hint: 'Only you can confirm this. Tick it when it is true.' }) });
    const approved = ['approved', 'live', 'paused', 'closed'].includes(e.status);
    add('approval', approved, approved ? `Approved by ${e.approved_by} (a second person); the protocol is locked` : e.status === 'review' ? 'Waiting for a second person to approve it' : 'Not yet sent for review',
      e.status === 'review' ? 'The person who sent it for review cannot approve it (four-eyes rule).' : 'Send it for review; a second person approves and the protocol is locked.');
    if (e.prereg_hash) add('fingerprint', e.prereg_hash === protocolHash(e), 'The protocol matches its fingerprint', 'The protocol was changed outside the amendment process. Do not launch; duplicate and re-approve.');
    // Lifecycle gates (M7.1): the ethics record for the current protocol, the second review after a pilot.
    const gs = await gateState(db, e);
    if (gs.ethicsOk) items.push({ id: 'ethics', level: 'ok', text: `Ethics: ${gs.currentEthics!.decision.replace(/_/g, ' ')} by ${gs.currentEthics!.approving_body}${gs.currentEthics!.reference ? ` (ref. ${gs.currentEthics!.reference})` : ''} for protocol version ${e.protocol_version}` });
    else items.push({ id: 'ethics', level: gs.settings.ethicsRequired ? 'todo' : 'warn', text: ethicsWarning(gs)!, hint: gs.settings.ethicsApprover === 'super_admin'
      ? 'The owner (Super Administrator) records his decision under “Lifecycle and approvals” on this tab (decision, date, reference; documents optional).'
      : 'Record the decision under “Lifecycle and approvals” on this tab (approving body, decision, date, reference, documents).' });
    if (gs.settings.translationReviewRequired) for (const i of items) if (i.id.startsWith('lang:') && i.level === 'warn' && /not reviewed/.test(i.text)) { i.level = 'todo'; i.hint = 'Translation review is required (Research Lab gate setting). Mark it as reviewed, or switch the language off.'; }
    if (['live', 'paused'].includes(e.status) && e.phase === 'soft') add('second_review', gs.secondReview, gs.secondReview ? 'Second review after the pilot recorded' : 'Second review after the pilot not recorded yet', gs.settings.secondReviewRequired ? 'Required before the full launch (Research Lab gate setting).' : 'Recommended before the full launch: a second person looks at the pilot answers.', gs.settings.secondReviewRequired ? 'todo' : 'warn');
    const ownerOpen = list.filter((x) => !x.done).length, admin = c.get('staff').role === 'admin';
    if (e.approved_by && e.approved_by === e.submitted_by) items.push({ id: 'four_eyes', level: 'warn', text: 'Approved by the same person who sent it for review', hint: 'Recommended: have a second person review before publishing.' });
    // For an admin the owner's confirmations advise but do not block ("Publish anyway").
    if (admin) for (const i of items) if (i.id.startsWith('owner:') && i.level === 'todo') i.level = 'warn';
    return c.json({ items, checklist: list, ownerOpen, advisory: admin, blocking: items.filter((i) => i.level === 'todo').length,
      readyToLaunch: e.status === 'approved' && (ownerOpen === 0 || admin) && e.prereg_hash === protocolHash(e) && !launchRefusal(gs, 'soft'), gates: gs.settings });
  });

  /** Status changes. Each checks where the study is now, who may do it, and logs the step. */
  const transition = (action: string, from: string[], to: string, rule?: (e: any, staff: { name: string }, note?: string) => Response | null | Promise<Response | null>) =>
    app.post(`/:id/${action}`, async (c) => {
      const e = await load(c.req.param('id'));
      if (!e) return c.json({ error: 'not_found' }, 404);
      if (!from.includes(e.status)) return c.json({ error: 'wrong_status', status: e.status }, 409);
      const note = ((await readJson(c)) as { note?: string } | undefined)?.note?.toString().trim().slice(0, 2000) || undefined;
      const s = c.get('staff');
      const stop = rule ? await rule(e, s, note) : null;
      if (stop) return stop;
      await db.query(`UPDATE experiments SET status = $2, updated_at = now() WHERE id = $1`, [e.id, to]);
      await log(e.id, s.name, action, note);
      await audit(deps, s, VERB[action] ?? action, e.title);
      return c.json({ ok: true });
    });

  transition('submit', ['draft'], 'review', async (e, s) => {
    const m = missing(e);
    if (m.length) return Response.json({ error: 'incomplete', missing: m }, { status: 400 });
    await db.query('UPDATE experiments SET submitted_by = $2 WHERE id = $1', [e.id, s.name]);
    return null;
  });
  transition('return', ['review'], 'draft', async (e, s, note) => {
    if (!note) return Response.json({ error: 'reason_required' }, { status: 400 });
    await db.query(`INSERT INTO experiment_gate_records (experiment_id, gate, decision, note, protocol_version, protocol_fingerprint, recorded_by) VALUES ($1,'protocol_review','changes_requested',$2,$3,$4,$5)`, [e.id, note, e.protocol_version, protocolHash(e), s.name]);
    return null;
  });
  transition('approve', ['review'], 'approved', async (e, s) => {
    // Four-eyes rule: the person who submitted a study cannot approve it.
    // …except an admin, for whom a second reviewer is a recommendation (the History says when they approved their own study).
    const own = e.submitted_by === s.name;
    if (own && (s as { role?: string }).role !== 'admin') return Response.json({ error: 'second_person_required' }, { status: 403 });
    await db.query('UPDATE experiments SET approved_by = $2, approved_at = now(), prereg_hash = $3 WHERE id = $1', [e.id, s.name, protocolHash(e)]);
    await db.query(`INSERT INTO experiment_gate_records (experiment_id, gate, decision, protocol_version, protocol_fingerprint, recorded_by) VALUES ($1,'protocol_review','approved',$2,$3,$4)`, [e.id, e.protocol_version, protocolHash(e), s.name]);
    if (own) await log(e.id, s.name, 'note', 'Approved by the same person who sent it for review (admin). Recommended: have a second person review before publishing.');
    return null;
  });
  // ------------------------------------------------------------ launching
  const announceSchema = z.object({ email: z.boolean().default(false), banner: z.boolean().default(false), news: z.boolean().default(false) }).strict();
  const launchSchema = z.object({ mode: z.enum(['soft', 'full']).default('full'), announce: announceSchema.default({ email: false, banner: false, news: false }), note: z.string().trim().max(2000).optional(), anyway: z.boolean().optional() }).strict();
  /** The owner's checklist: blocks a launch for everyone except an admin who confirms "anyway" (recorded in the History). */
  async function checklistGate(e: any, s: { name: string; role?: string }, anyway: boolean | undefined): Promise<Response | null> {
    const open = checklist(e).filter((x) => !x.done);
    if (!open.length) return null;
    if (s.role !== 'admin' || !anyway) return Response.json({ error: 'checklist_open', open: open.map((x) => x.text), canOverride: s.role === 'admin' }, { status: 409 });
    await log(e.id, s.name, 'note', `Launched with ${open.length} unconfirmed checklist ${open.length === 1 ? 'item' : 'items'}: ${open.map((x) => x.id).join(', ')}`);
    return null;
  }

  /** Full launch: listed on the Research page, plus the announcements chosen (e-mail to subscribers, pop-up, news item). */
  async function goFull(e: any, staff: { name: string }, announce: z.infer<typeof announceSchema>) {
    await db.query(`UPDATE experiments SET status = 'live', phase = 'full', announce = $2::jsonb, launched_at = COALESCE(launched_at, now()), full_launched_at = now(), updated_at = now() WHERE id = $1`, [e.id, JSON.stringify(announce)]);
    if (announce.email) await queueInvitation(db, e.id, staff.name);
    const channels = [announce.email && 'e-mail to subscribers', announce.banner && 'pop-up on the website and in the app', announce.news && 'item in AI Policy News'].filter(Boolean);
    await log(e.id, staff.name, 'launch', `Full launch. Listed on the Research page${channels.length ? `; announced by ${channels.join(', ')}` : ''}.`);
  }

  /** Launch an approved study (soft: a pilot reachable only by its link; full: public), or resume a paused one. */
  app.post('/:id/launch', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const body = launchSchema.safeParse((await readJson(c)) ?? {});
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const s = c.get('staff');
    if (e.status === 'paused') {
      await db.query(`UPDATE experiments SET status = 'live', updated_at = now() WHERE id = $1`, [e.id]);
      await log(e.id, s.name, 'launch', 'Resumed'); await audit(deps, s, 'resumed an experiment', e.title);
      return c.json({ ok: true });
    }
    if (e.status !== 'approved') return c.json({ error: 'wrong_status', status: e.status }, 409);
    if (e.prereg_hash !== protocolHash(e)) return c.json({ error: 'protocol_changed' }, 409);
    // Lifecycle gates that are switched on (ethics approval, translation review): never overridden, not even by an admin.
    const refused = launchRefusal(await gateState(db, e), body.data.mode);
    if (refused) return c.json(refused, 409);
    // The owner's checklist (ethics approval, data protection …): confirmed before any launch, pilot included — advisory for an admin.
    const gate = await checklistGate(e, s, body.data.anyway);
    if (gate) return gate;
    if (body.data.mode === 'soft') {
      await db.query(`UPDATE experiments SET status = 'live', phase = 'soft', launched_at = COALESCE(launched_at, now()), soft_launched_at = now(), updated_at = now() WHERE id = $1`, [e.id]);
      await log(e.id, s.name, 'launch', 'Soft launch (pilot): reachable only by its link; not listed or announced. Pilot answers are kept apart.');
    } else await goFull(e, s, body.data.announce);
    await audit(deps, s, body.data.mode === 'soft' ? 'soft-launched an experiment' : 'launched an experiment', e.title);
    return c.json({ ok: true });
  });

  /** From soft to full launch. If the plan was amended during the pilot, a second person must do this (four-eyes). */
  app.post('/:id/go-full', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    if (e.status !== 'live' || e.phase !== 'soft') return c.json({ error: 'wrong_status', status: e.status }, 409);
    const body = z.object({ announce: announceSchema.default({ email: false, banner: false, news: false }), pilot: z.enum(['keep', 'discard']).default('keep'), anyway: z.boolean().optional() }).strict().safeParse((await readJson(c)) ?? {});
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const s = c.get('staff');
    const last = (await db.query<{ amended_by: string }>('SELECT amended_by FROM experiment_amendments WHERE experiment_id = $1 ORDER BY version DESC LIMIT 1', [e.id])).rows[0];
    if (last && last.amended_by === s.name && s.role !== 'admin') return c.json({ error: 'second_person_required' }, 403);
    const refused = launchRefusal(await gateState(db, e), 'go-full');
    if (refused) return c.json(refused, 409);
    const gate = await checklistGate(e, s, body.data.anyway);
    if (gate) return gate;
    if (body.data.pilot === 'discard') {
      const n = (await db.query('DELETE FROM experiment_responses WHERE experiment_id = $1 AND pilot RETURNING id', [e.id])).rows.length;
      await log(e.id, s.name, 'pilot-discarded', `${n} pilot answers deleted before the full launch`);
    }
    await goFull(e, s, body.data.announce);
    await audit(deps, s, 'moved an experiment from soft to full launch', e.title);
    return c.json({ ok: true });
  });

  /** Change a study after approval: a new protocol version with a reason, logged and shown on the public pre-registration. */
  app.post('/:id/amend', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    if (!['approved', 'live', 'paused'].includes(e.status) && !(e.status === 'closed' && c.get('staff').role === 'admin')) return c.json({ error: 'wrong_status', status: e.status }, 409);
    const body = z.object({ reason: z.string().trim().min(10).max(2000), changes: editSchema }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')), messages: body.error.issues.slice(0, 5).map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
    const ch = body.data.changes as Record<string, unknown>;
    const cols = Object.keys(ch).filter((k) => JSON.stringify(ch[k]) !== JSON.stringify(e[k]));
    if (!cols.length) return c.json({ error: 'no_changes' }, 400);
    // A live study keeps its versions and question ids, so answers before and after the change stay comparable.
    if (ch.design && e.status !== 'approved' && c.get('staff').role !== 'admin') {
      const before = normalise(e.design), after = normalise(ch.design);
      const gone = before.conditions.filter((v) => !after.conditions.some((x) => x.id === v.id)).map((v) => v.name);
      const lost = before.questions.filter((q) => !after.questions.some((x) => x.id === q.id && x.type === q.type)).map((q) => q.id);
      if (gone.length || lost.length) return c.json({ error: 'incompatible_change', detail: { versions: gone, questions: lost } }, 409);
    }
    const s = c.get('staff');
    const { version } = await saveAmendment(e, ch, cols, body.data.reason, s);
    return c.json({ ok: true, version, changed: cols });
  });
  transition('pause', ['live'], 'paused');
  transition('close', ['live', 'paused', 'approved'], 'closed', async (e) => { await db.query('UPDATE experiments SET closed_at = now() WHERE id = $1', [e.id]); return null; });
  /** Admin only: reopen a closed study. It comes back paused (nobody can start yet); "Resume" opens it. */
  transition('reopen', ['closed'], 'paused', async (e, s) => {
    if ((s as { role?: string }).role !== 'admin') return Response.json({ error: 'not_allowed' }, { status: 403 });
    await db.query(`UPDATE experiments SET closed_at = NULL, phase = COALESCE(phase, 'full') WHERE id = $1`, [e.id]);
    return null;
  });

  app.post('/:id/duplicate', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const s = c.get('staff');
    const title = `${e.title} (new version)`.slice(0, 140);
    for (let i = 2; i < 60; i++) {
      const { rows } = await db.query<{ id: string }>(`INSERT INTO experiments (slug, title, summary, question, hypotheses, analysis_plan, target_n, minutes, jurisdictions, consent_text, thanks_text, design, created_by,
          scientific_title, eligibility, duration_text, language, launch_checklist, translations)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14,$15,$16,$17,$18::jsonb,$19::jsonb) ON CONFLICT (slug) DO NOTHING RETURNING id`,
        [`${e.slug.replace(/-v\d+$/, '')}-v${i}`, title, e.summary, e.question, e.hypotheses, e.analysis_plan, e.target_n, e.minutes, e.jurisdictions, e.consent_text, e.thanks_text, JSON.stringify(e.design), s.name,
          e.scientific_title, e.eligibility, e.duration_text, e.language, JSON.stringify(checklist(e).map((x) => ({ id: x.id, text: x.text, done: false, by: null, at: null }))),
          JSON.stringify(Object.fromEntries(Object.entries((e.translations ?? {}) as Translations).map(([l, t]) => [l, { ...t, texts: Object.fromEntries(Object.entries(t!.texts).filter(([k]) => k !== 'title')) }])))]);
      if (rows[0]) {
        await log(rows[0].id, s.name, 'created', `copied from ${e.slug}`);
        await audit(deps, s, 'duplicated an experiment', e.title);
        return c.json({ id: rows[0].id }, 201);
      }
    }
    return c.json({ error: 'exists' }, 409);
  });

  app.delete('/:id', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    if (e.status !== 'draft') return c.json({ error: 'draft_locked' }, 409);
    await db.query('DELETE FROM experiments WHERE id = $1', [e.id]);
    await audit(deps, c.get('staff'), 'deleted a draft experiment', e.title);
    return c.body(null, 204);
  });

  // Results: distributions per question and version. Free-text answers are listed (newest first).
  // ------------------------------------------------------------ analysis and fieldwork
  const respRows = async (id: string) => (await db.query<any>(`SELECT condition, answers, meta, quality, source, code, pilot, protocol_version, language, submitted_on::text AS submitted_on
    FROM experiment_responses WHERE experiment_id = $1 ORDER BY id DESC`, [id])).rows;

  /** Results with statistics. ?clean=1 leaves out flagged responses; ?by=p_age (etc.) breaks results down by a profile question. */
  app.get('/:id/results', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const all = await respRows(e.id);
    // Pilot answers are kept apart: shown during the soft launch, left out afterwards unless asked for.
    const pilotWanted = c.req.query('pilot') ? c.req.query('pilot') === '1' : e.phase === 'soft';
    const v = Number(c.req.query('version')) || null;
    const lang = c.req.query('lang');
    const rows = all.filter((r) => (pilotWanted ? true : !r.pilot) && (!v || r.protocol_version === v) && (!lang || r.language === lang));
    const by = c.req.query('by');
    // Choice-game effects (AMCE) are only estimated from the minimum number of respondents on — the same threshold as for any public figure.
    // The same minimum applies to the inbox task's accuracy and adherence figures (per version).
    const hasInbox = normalise(e.design).questions.some((q) => q.type === 'inbox');
    const a = analyse(e.design as Design, rows, { clean: c.req.query('clean') === '1', by: by && /^p_[a-z]+$/.test(by) ? by : undefined, amceMin: cfg.registryCellMin, k: hasInbox ? cfg.registryCellMin : 1 });
    const versionsUsed = [...new Set(all.map((r) => r.protocol_version))].sort();
    const daily: Record<string, number> = {};
    for (const r of rows) daily[r.submitted_on] = (daily[r.submitted_on] ?? 0) + 1;
    const ai2 = inboxQuestion(e.design) ? summariseArm2(await arm2Rows(db, e.id), e.design) : [];
    return c.json({ ...a, arm2: ai2, minN: cfg.registryCellMin, findings: keyFindings(a), target: e.target_n, format: normalise(e.design).format, profile: normalise(e.design).settings.profile, daily: Object.entries(daily).sort().map(([day, n]) => ({ day, n })),
      pilot: { included: pilotWanted, count: all.filter((r) => r.pilot).length }, protocolVersions: versionsUsed, protocolVersion: v,
      languagesUsed: [...new Set(all.map((r) => r.language))].sort().map((code) => ({ code, name: langName(code) })), language: lang ?? null, atLeast: normalise(e.design).settings.autoClose === false });
  });

  /** Fieldwork: starts and completions by version and link, quality flags, pace and quotas. */
  app.get('/:id/fieldwork', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const d = normalise(e.design);
    const starts = (await db.query<any>(`SELECT condition, source, day::text AS day, n FROM experiment_starts WHERE experiment_id = $1`, [e.id])).rows;
    const rows = await respRows(e.id);
    const sum = (xs: { n: number }[]) => xs.reduce((a, x) => a + x.n, 0);
    const sources = [...new Set([...starts.map((s) => s.source), ...rows.map((r) => r.source ?? 'direct')])].sort();
    const flags = ['speeder', 'straightline', 'same_choice', 'failed_check', 'rushed_case', 'same_decision', 'timing_mismatch'];
    // The soft launch shows the pilot's numbers; afterwards the main study's.
    const scopePilot = e.phase === 'soft';
    const main = rows.filter((r) => !!r.pilot === scopePilot);
    const reached = new Map((await db.query<{ screen: string; n: number }>('SELECT screen, n FROM experiment_screens WHERE experiment_id = $1 AND pilot = $2', [e.id, scopePilot])).rows.map((r) => [r.screen, r.n]));
    const funnel = funnelScreens(d).map((x) => ({ ...x, reached: x.screen === 'completed' ? main.length : reached.get(x.screen) ?? 0 }));
    const bands = main.map((r) => Number(r.meta?.durationBucketSec)).filter((x) => Number.isFinite(x) && x > 0).sort((x, y) => x - y);
    const BANDS = [0, 30, 60, 120, 300, 600, 1200, 1800, 3600];
    const medianUpTo = bands.length ? bands[Math.floor((bands.length - 1) / 2)]! : null;
    const breakdowns = (d.settings.breakdowns ?? []).map((id) => d.questions.find((q) => q.id === id)).filter((q): q is NonNullable<typeof q> => !!q).map((q) => ({ id: q.id, label: q.label || q.prompt,
      options: q.options!.map((o) => ({ code: o.code, label: o.label, n: main.filter((r) => r.answers?.[q.id] === o.code).length })) }));
    const days: Record<string, { started: number; completed: number }> = {};
    for (const s of starts) (days[s.day] ??= { started: 0, completed: 0 }).started += s.n;
    for (const r of rows) (days[r.submitted_on] ??= { started: 0, completed: 0 }).completed += 1;
    const last7 = rows.filter((r) => Date.now() - new Date(r.submitted_on).getTime() < 7 * 864e5).length;
    const remaining = Math.max(0, e.target_n - rows.filter((r) => !r.pilot).length);
    return c.json({
      target: e.target_n, completed: rows.filter((r) => !r.pilot).length, pilot: rows.filter((r) => r.pilot).length, phase: e.phase, started: sum(starts), quotaPerVersion: d.settings.quotaPerVersion ?? null,
      versions: d.conditions.map((v) => ({ id: v.id, name: v.name, started: sum(starts.filter((s) => s.condition === v.id)), completed: rows.filter((r) => r.condition === v.id).length })),
      sources: sources.map((src) => ({ source: src, started: sum(starts.filter((s) => s.source === src)), completed: rows.filter((r) => (r.source ?? 'direct') === src).length })),
      quality: { flagged: rows.filter((r) => r.quality?.length).length, ...Object.fromEntries(flags.map((f) => [f, rows.filter((r) => r.quality?.includes(f)).length])) },
      channels: { web: rows.filter((r) => r.meta?.channel !== 'app').length, app: rows.filter((r) => r.meta?.channel === 'app').length },
      daily: Object.entries(days).sort().map(([day, x]) => ({ day, ...x })),
      pace: { last7, perDay: Math.round((last7 / 7) * 10) / 10, daysToTarget: last7 && remaining ? Math.ceil(remaining / (last7 / 7)) : null },
      scope: scopePilot ? 'pilot' : 'main', declined: (await db.query<{ n: number }>('SELECT coalesce(sum(declined), 0)::int AS n FROM experiment_starts WHERE experiment_id = $1', [e.id])).rows[0]!.n,
      funnel, breakdowns, atLeast: d.settings.autoClose === false, allocation: d.settings.allocation ?? 'balanced', gates: d.settings.gates !== false,
      screenouts: await (async () => { const so = (await db.query<{ reason: string; n: number }>('SELECT reason, n FROM experiment_screenouts WHERE experiment_id = $1 AND pilot = $2', [e.id, scopePilot])).rows;
        return d.questions.filter((q) => q.gate).map((q) => ({ question: q.id, reason: q.gate!.reason, label: `${q.label || q.id}: ${q.gate!.codes.map((c) => q.options!.find((o) => o.code === c)?.label ?? c).join(' / ')}`, n: so.find((x) => x.reason === q.gate!.reason)?.n ?? 0 })); })(),
      // Inbox tasks: median time per case (server clock, else the browser's), by case and by position.
      caseTimes: d.questions.filter((q) => q.type === 'inbox').map((q) => { const v = main.flatMap((r) => (Array.isArray(r.answers?.[q.id]) ? r.answers[q.id] : []) as any[]), t = (xs: any[]) => median(xs.map((z) => z.serverMs ?? z.clientMs).filter((z) => typeof z === 'number'));
        return { question: q.id, overall: t(v), byCase: q.inbox!.cases.map((c) => ({ code: c.code, label: c.label ?? c.subject, n: v.filter((z) => z.case === c.code).length, medianMs: t(v.filter((z) => z.case === c.code)) })),
          byPosition: q.inbox!.cases.map((_, i) => ({ position: i + 1, medianMs: t(v.filter((z) => z.pos === i + 1)) })) }; }),
      byLanguage: languageStatus(e).filter((l) => l.offered || main.some((r) => r.language === l.code)).map((l) => ({ code: l.code, name: l.name, n: main.filter((r) => r.language === l.code).length, reviewed: l.reviewed })),
      // Time is stored in rough bands only, so the median is a band: "between X and Y".
      duration: medianUpTo ? { n: bands.length, fromSec: BANDS[BANDS.indexOf(medianUpTo) - 1] ?? 0, toSec: medianUpTo, plannedMinutes: e.minutes } : null,
      planned: { soft: e.planned_soft_on, full: e.planned_full_on, close: e.planned_close_on },
    });
  });

  const display = (q: any, v: any): string => {
    if (v === undefined || v === null) return '';
    const lab = (code: string) => q.options?.find((o: any) => o.code === code)?.label ?? code;
    switch (q.type) {
      case 'single': return lab(v);
      case 'multi': return (v as string[]).map(lab).join('; ');
      case 'ranking': return (v as string[]).map((c, i) => `${i + 1}. ${lab(c)}`).join('; ');
      case 'matrix': return q.statements.map((s: any) => `${s.label}: ${v[s.code] ?? '–'}`).join('; ');
      case 'conjoint': return (v as any[]).map((t, i) => `#${i + 1} chose ${t.choice.toUpperCase()}`).join('; ');
      case 'inbox': return (v as any[]).map((t) => `#${t.pos} ${t.case}/${t.name}: ${t.decision}${t.correct ? '' : ' (not the ground truth)'}, certainty ${t.certainty}`).join('; ');
      case 'cards': return (v as any[]).map((t, i) => `#${i + 1} ${lab(t.answer)}${typeof t.ms === 'number' ? ` (${(t.ms / 1000).toFixed(1)} s)` : ''}`).join('; ');
      case 'allocation': return q.options.map((o: any) => `${o.label}: ${v[o.code] ?? 0}`).join('; ');
      case 'maxdiff': return (v as any[]).map((t, i) => `#${i + 1} most: ${lab(t.best)}, least: ${lab(t.worst)}`).join('; ');
      case 'sort': return q.options.map((o: any) => `${o.label} → ${q.buckets.find((b: any) => b.code === v[o.code])?.label ?? '–'}`).join('; ');
      default: return String(v);
    }
  };
  const allQuestions = (d: Design) => (normalise(d).settings.profile ? [...normalise(d).questions, ...PROFILE] : normalise(d).questions);

  /** Respondents: one row each (anonymous code, version, link, channel, time, quality flags, profile). */
  app.get('/:id/respondents', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const d = normalise(e.design);
    const flag = c.req.query('flag'), version = c.req.query('version'), src = c.req.query('source');
    let rows = await respRows(e.id);
    if (flag === 'any') rows = rows.filter((r) => r.quality?.length); else if (flag === 'clean') rows = rows.filter((r) => !r.quality?.length); else if (flag) rows = rows.filter((r) => r.quality?.includes(flag));
    if (version) rows = rows.filter((r) => r.condition === version);
    if (src) rows = rows.filter((r) => (r.source ?? 'direct') === src);
    const p = Math.max(1, Number(c.req.query('page')) || 1);
    const vname = Object.fromEntries(d.conditions.map((v) => [v.id, v.name]));
    const prof = (r: any) => Object.fromEntries(PROFILE.map((q) => [q.id, r.answers[q.id] ? display(q, r.answers[q.id]) : null]));
    return c.json({ total: rows.length, page: p, pageSize: 50, profile: d.settings.profile,
      items: rows.slice((p - 1) * 50, p * 50).map((r) => ({ code: r.code ?? '—', version: vname[r.condition] ?? r.condition, source: r.source ?? 'direct', channel: r.meta?.channel ?? 'web',
        month: r.submitted_on.slice(0, 7), seconds: r.meta?.durationBucketSec ?? null, quality: r.quality ?? [], language: r.language, profile: prof(r) })) });
  });

  app.get('/:id/respondents/:code', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const r = (await db.query<any>(`SELECT condition, answers, meta, quality, source, code, to_char(submitted_on, 'YYYY-MM') AS month FROM experiment_responses WHERE experiment_id = $1 AND code = $2`, [e.id, c.req.param('code')])).rows[0];
    if (!r) return c.json({ error: 'not_found' }, 404);
    const d = normalise(e.design);
    const qs = questionsFor(d, r.condition);
    const detail = (q: any, v: any) => q.type === 'conjoint' ? (v as any[]).map((t) => ({ a: q.attributes.map((at: any) => at.levels.find((l: any) => l.code === t.a[at.code])?.label), b: q.attributes.map((at: any) => at.levels.find((l: any) => l.code === t.b[at.code])?.label), choice: t.choice }))
      : q.type === 'inbox' ? (v as any[]).map((t) => ({ inbox: true, pos: t.pos, case: t.case, name: t.name, origin: t.origin, truth: t.truth, ai: t.ai ? `${t.ai.recommendation} (${t.ai.correct ? 'correct' : 'deliberately wrong'})` : null, decision: t.decision, certainty: t.certainty, reason: t.reason, helpful: t.helpful, ms: t.serverMs ?? t.clientMs }))
      : q.type === 'cards' ? (v as any[]).map((t) => ({ card: q.attributes.map((at: any) => at.levels.find((l: any) => l.code === t.levels[at.code])?.label), answer: q.options.find((o: any) => o.code === t.answer)?.label })) : undefined;
    await audit(deps, c.get('staff'), 'opened a respondent’s answers', `${e.title} · ${r.code}`);
    return c.json({ code: r.code, version: d.conditions.find((v) => v.id === r.condition)?.name ?? r.condition, source: r.source ?? 'direct', channel: r.meta?.channel ?? 'web', month: r.month,
      seconds: r.meta?.durationBucketSec ?? null, quality: r.quality ?? [],
      answers: qs.filter((q) => q.type !== 'info').map((q) => ({ id: q.id, type: q.type, prompt: q.prompt, answer: display(q, r.answers[q.id]) || null, detail: r.answers[q.id] !== undefined ? detail(q, r.answers[q.id]) : undefined,
        attributes: q.attributes?.map((a) => a.label) })) });
  });

  // ------------------------------------------------------------ sharing and publishing
  const siteUrl = cfg.publicSiteUrl.replace(/\/$/, '');
  const shareKit = (e: any) => ({
    previewUrl: e.preview_key ? `${siteUrl}/experiments/preview/?k=${e.preview_key}` : null,
    publicUrl: `${siteUrl}/experiments/?s=${e.slug}`,
    protocolUrl: e.prereg_hash ? `${siteUrl}/experiments/protocol/?s=${e.slug}` : null,
    resultsUrl: e.results_public ? `${siteUrl}/experiments/results/?s=${e.slug}` : null,
    links: SOURCES.map(([src, label]) => ({ source: src, label, url: `${siteUrl}/experiments/?s=${e.slug}&src=${src}` })),
  });
  app.get('/:id/share', async (c) => { const e = await load(c.req.param('id')); return e ? c.json(shareKit(e)) : c.json({ error: 'not_found' }, 404); });
  /** Creates (or replaces) the private preview link: anyone with it can try the study; nothing they answer is stored. */
  app.post('/:id/share/preview', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const key = crypto.randomBytes(18).toString('base64url');
    await db.query('UPDATE experiments SET preview_key = $2 WHERE id = $1', [e.id, key]);
    await log(e.id, c.get('staff').name, 'preview-link', 'New private preview link created');
    await audit(deps, c.get('staff'), 'created a preview link for an experiment', e.title);
    return c.json(shareKit({ ...e, preview_key: key }));
  });
  app.delete('/:id/share/preview', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    await db.query('UPDATE experiments SET preview_key = NULL WHERE id = $1', [e.id]);
    await log(e.id, c.get('staff').name, 'preview-link', 'Private preview link switched off');
    return c.json(shareKit({ ...e, preview_key: null }));
  });

  /** A first draft of the public summary: written by the AI from the key findings only, or assembled from them without AI. */
  app.post('/:id/draft-summary', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const rows = (await respRows(e.id)).filter((r) => !r.pilot);
    const a = analyse(e.design as Design, rows, { clean: true, k: cfg.registryCellMin, includeText: false });
    const findings = keyFindings(a).slice(0, 6);
    const fallback = `${findings.slice(0, 2).map((f) => f.text).join(' ')} Respondents chose to take part, so the results describe them, not the whole population.`.trim();
    if (!findings.length) return c.json({ summary: '', source: 'none' });
    if (deps.ai?.status().enabled) {
      try {
        const r = await deps.ai.json({ task: 'experiments.summary', prompt: loadPrompt('results-writer'), schema: z.object({ summary: z.string().min(20).max(1200) }),
          input: { title: e.title, question: e.question, respondents: a.total, findings: findings.map((f) => f.text) }, maxTokens: 800, effort: 'low' });
        return c.json({ summary: r.data.summary, source: 'ai', model: r.model });
      } catch { /* fall through to the rule-based draft */ }
    }
    return c.json({ summary: fallback, source: 'rules' });
  });

  /** Publish the results of a closed study on the website and in the app (aggregates only, small groups hidden). */
  app.post('/:id/publish-results', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    if (e.status !== 'closed') return c.json({ error: 'wrong_status', status: e.status }, 409);
    const body = z.object({ summary: z.string().trim().min(20).max(2000) }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: ['summary'] }, 400);
    // Results of nobody are not results (QA F10): at least one respondent outside the pilot is required.
    const respondents = (await respRows(e.id)).filter((r) => !r.pilot).length;
    if (!respondents) return c.json({ error: 'no_respondents', message: 'There are no respondents outside the pilot, so there are no results to publish.' }, 409);
    await db.query('UPDATE experiments SET results_public = true, results_summary = $2, results_published_at = now(), updated_at = now() WHERE id = $1', [e.id, body.data.summary]);
    await log(e.id, c.get('staff').name, 'publish-results', null);
    await audit(deps, c.get('staff'), 'published experiment results', e.title);
    return c.json({ ok: true });
  });
  app.post('/:id/unpublish-results', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    await db.query('UPDATE experiments SET results_public = false, updated_at = now() WHERE id = $1', [e.id]);
    await log(e.id, c.get('staff').name, 'unpublish-results', null);
    await audit(deps, c.get('staff'), 'took experiment results offline', e.title);
    return c.json({ ok: true });
  });

  // ------------------------------------------------------------ exports
  /** Excel: respondents (labels), long-format sheets for choice games and card decks, a summary, the codebook, fieldwork and history. */
  app.get('/:id/responses.xlsx', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const d = normalise(e.design);
    const qs = allQuestions(d).filter((q) => q.type !== 'info' && q.type !== 'story');
    const rows = (await respRows(e.id)).sort(() => Math.random() - 0.5);
    const vname = Object.fromEntries(d.conditions.map((v) => [v.id, v.name]));
    const respCols = [{ header: 'Respondent', key: 'code', width: 11 }, { header: 'Version', key: 'version', width: 22 }, { header: 'Month', key: 'month', width: 10 },
      { header: 'Link', key: 'source', width: 12 }, { header: 'Channel', key: 'channel', width: 10 }, { header: 'Time taken (s, rounded)', key: 'dur', width: 12 }, { header: 'Quality flags', key: 'quality', width: 20 }, { header: 'Pilot (1/0)', key: 'pilot', width: 8 }, { header: 'Protocol version', key: 'pv', width: 8 }, { header: 'Language', key: 'language', width: 9 },
      ...qs.map((q) => ({ header: `${q.id}: ${q.prompt}`.slice(0, 120), key: q.id, width: q.type === 'longtext' ? 60 : 30 }))];
    const responses = rows.map((r) => ({ code: r.code ?? '', version: vname[r.condition] ?? r.condition, month: r.submitted_on.slice(0, 7), source: r.source ?? 'direct', channel: r.meta?.channel ?? '',
      dur: r.meta?.durationBucketSec ?? '', quality: (r.quality ?? []).join('; '), pilot: r.pilot ? 1 : 0, pv: r.protocol_version, language: r.language, ...Object.fromEntries(qs.map((q) => [q.id, display(q, r.answers[q.id])])) }));
    const sheets: { name: string; rows: Record<string, unknown>[]; columns: { header: string; key: string; width?: number }[] }[] = [{ name: 'Respondents', rows: responses, columns: respCols }];
    for (const q of d.questions.filter((q) => q.type === 'maxdiff')) {
      sheets.push({ name: `Best-worst ${q.id}`.slice(0, 31), rows: rows.flatMap((r) => ((r.answers[q.id] ?? []) as any[]).map((t, i) => ({ code: r.code, version: vname[r.condition], set: i + 1, items: t.set.join(' '), best: t.best, worst: t.worst }))),
        columns: [{ header: 'Respondent', key: 'code', width: 11 }, { header: 'Version', key: 'version', width: 20 }, { header: 'Set', key: 'set' }, { header: 'Items shown (codes)', key: 'items', width: 40 }, { header: 'Most (code)', key: 'best', width: 14 }, { header: 'Least (code)', key: 'worst', width: 14 }] });
    }
    for (const q of d.questions.filter((q) => q.type === 'conjoint' || q.type === 'cards')) {
      const long = rows.flatMap((r) => ((r.answers[q.id] ?? []) as any[]).flatMap((t, i) => q.type === 'conjoint'
        ? (['a', 'b'] as const).map((side) => ({ code: r.code, version: vname[r.condition], pilot: r.pilot ? 1 : 0, language: r.language, task: i + 1, profile: side.toUpperCase(), chosen: t.choice === side ? 1 : 0, order: (t.order ?? q.attributes!.map((a) => a.code)).join(' '), ms: t.ms ?? '', ...t[side] }))
        : [{ code: r.code, version: vname[r.condition], card: i + 1, answer: t.answer, ms: t.ms ?? '', ...t.levels }]));
      sheets.push({ name: `${q.type === 'conjoint' ? 'Choices' : 'Cards'} ${q.id}`.slice(0, 31), rows: long, columns: [{ header: 'Respondent', key: 'code', width: 11 }, { header: 'Version', key: 'version', width: 20 },
        ...(q.type === 'conjoint' ? [{ header: 'Pilot (1/0)', key: 'pilot' }, { header: 'Language', key: 'language' }, { header: 'Task', key: 'task' }, { header: 'Profile', key: 'profile' }, { header: 'Chosen (1/0)', key: 'chosen' }, { header: 'Feature order shown (codes)', key: 'order', width: 44 }, { header: 'Time for the task (ms)', key: 'ms', width: 14 }] : [{ header: 'Card', key: 'card' }, { header: 'Answer (code)', key: 'answer' }, { header: 'Time (ms)', key: 'ms' }]),
        ...q.attributes!.map((a) => ({ header: `${a.label} (code)`, key: a.code, width: 18 }))] });
    }
    for (const q of d.questions.filter((q) => q.type === 'inbox')) {
      const vr = [...vignetteRows(d, q, rows), ...arm2VignetteRows(q, await arm2Rows(db, e.id))];
      sheets.push({ name: `Cases ${q.id}`.slice(0, 31), rows: vr, columns: VIGNETTE_COLS.map((k) => ({ header: k, key: k, width: k === 'rationale_text' ? 60 : 14 })) });
    }
    const a = analyse(d, rows);
    const summary: Record<string, unknown>[] = [];
    for (const q of a.questions as any[]) for (const pv of q.perVersion ?? []) {
      if (pv.options && q.type !== 'ranking') for (const o of pv.options) summary.push({ q: q.id, prompt: q.prompt, version: pv.name, answer: o.label, n: o.n, pct: o.pct, ci: o.lo == null ? '' : `${o.lo}–${o.hi}`, answered: pv.answered });
      else if (q.type === 'ranking') for (const o of pv.options) summary.push({ q: q.id, prompt: q.prompt, version: pv.name, answer: o.label, n: `mean rank ${o.meanRank}`, pct: o.first, ci: '% ranked first', answered: pv.answered });
      else if (pv.mean !== undefined) summary.push({ q: q.id, prompt: q.prompt, version: pv.name, answer: 'mean', n: pv.mean, pct: '', ci: pv.lo == null ? '' : `${pv.lo}–${pv.hi}`, answered: pv.answered });
      else if (pv.statements) for (const s of pv.statements) summary.push({ q: q.id, prompt: q.prompt, version: pv.name, answer: s.label, n: s.mean, pct: '', ci: s.lo == null ? '' : `${s.lo}–${s.hi}`, answered: s.n });
      else if (pv.attributes) for (const at of pv.attributes) for (const l of at.levels) summary.push({ q: q.id, prompt: q.prompt, version: pv.name, answer: `${at.label}: ${l.label}`, n: q.type === 'conjoint' ? l.shown : l.cards, pct: q.type === 'conjoint' ? l.pct : l.options?.[0]?.pct, ci: q.type === 'conjoint' ? `${l.lo}–${l.hi} (% chosen)` : `% “${l.options?.[0]?.label}”`, answered: pv.answered });
      else summary.push({ q: q.id, prompt: q.prompt, version: pv.name, answer: 'free text: see Respondents', n: pv.answered, pct: '', ci: '', answered: pv.answered });
    }
    const codebook = codebookRows(d, languageStatus(e).filter((l) => l.offered).map((l) => l.code));
    const history = (await db.query<any>(`SELECT at::text AS at, actor, action, note FROM experiment_events WHERE experiment_id = $1 ORDER BY at, id`, [e.id])).rows;
    const col = (header: string, key: string, width?: number) => ({ header, key, width });
    sheets.push(
      { name: 'Summary', rows: summary, columns: [col('Question', 'q', 10), col('Question text', 'prompt', 50), col('Version', 'version', 20), col('Answer', 'answer', 34), col('Count / mean', 'n', 14), col('%', 'pct', 8), col('95% CI / note', 'ci', 18), col('Answered', 'answered', 10)] },
      { name: 'Codebook', rows: codebook, columns: [col('Variable', 'variable', 26), col('Question', 'q', 12), col('Name', 'name', 30), col('Type', 'type', 10), col('Question text', 'prompt', 50), col('Code', 'code', 16), col('Label', 'label', 40)] },
      { name: 'Change log', rows: history, columns: [col('When', 'at', 22), col('Who', 'actor', 18), col('What', 'action', 18), col('Note', 'note', 60)] },
    );
    const file = await workbook(`aipolicy Research: ${e.title}`, [
      `${rows.length} responses of a target of ${e.target_n}. Format: ${d.format}. Versions: ${d.conditions.map((v) => `${v.name} (${rows.filter((r) => r.condition === v.id).length})`).join(', ')}.`,
      'Rows are shuffled and dates are given by month only. Respondent codes are random and cannot be linked to a person.',
      'Quality flags: speeder (under a third of the planned time), straightline (identical answers across a grid, deck or choice game), same_choice (the same side chosen in every task of a choice game), failed_check (attention check).',
      e.prereg_hash ? `Pre-registered protocol fingerprint (SHA-256): ${e.prereg_hash}` : 'Protocol not yet locked by pre-registration.',
      ...(d.questions.some((q) => q.type === 'inbox') ? ['The “Cases” sheet has one row per respondent and case. Its rationale_text column is free text typed by respondents and may contain personal data: store and share it accordingly.'] : []),
    ], sheets);
    await audit(deps, c.get('staff'), 'downloaded experiment responses (Excel)', e.title, { rows: rows.length });
    return c.body(new Uint8Array(file), 200, { 'Content-Type': XLSX, 'Content-Disposition': `attachment; filename="aipolicy-experiment-${e.slug}-${new Date().toISOString().slice(0, 10)}.xlsx"` });
  });

  /** CSV for statistics software: one row per respondent, numeric codes (multi → 0/1 columns, matrix → one column per statement, ranking → rank per option). */
  app.get('/:id/responses.csv', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const d = normalise(e.design);
    const qs = allQuestions(d).filter((q) => !['info', 'story', 'conjoint', 'cards', 'maxdiff'].includes(q.type));
    const rows = (await respRows(e.id)).sort(() => Math.random() - 0.5);
    const armOf = Object.fromEntries(d.conditions.map((v) => [v.id, v.label ?? v.id]));
    const cols = ['respondent', 'version', 'arm', 'pilot', 'protocol_version', 'language', 'submitted_month', 'source', 'channel', 'duration_bucket_sec', 'flag_speeder', 'flag_straightline', 'flag_same_choice', 'flag_failed_check'];
    for (const q of qs) {
      if (q.type === 'multi') for (const o of q.options ?? []) cols.push(`${q.id}__${o.code}`);
      else if (q.type === 'ranking') for (const o of q.options ?? []) cols.push(`${q.id}__rank_${o.code}`);
      else if (q.type === 'matrix') for (const st of q.statements ?? []) cols.push(`${q.id}__${st.code}`);
      else if (q.type === 'allocation' || q.type === 'sort') for (const o of q.options ?? []) cols.push(`${q.id}__${o.code}`);
      else if (q.type === 'inbox') cols.push(`${q.id}__n_correct`, `${q.id}__n_approve`);     // the decisions themselves are in the vignettes file; free-text reasons only there
      else cols.push(q.id);
    }
    const cell = (v: unknown) => { const s = v == null ? '' : String(v); return /[",\n\r]|^[=+\-@\t]/.test(s) ? `"${(/^[=+\-@\t]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` : s; };
    const lines = rows.map((r) => {
      const fl = r.quality ?? [];
      const rec: Record<string, unknown> = { respondent: r.code ?? '', version: r.condition, arm: armOf[r.condition] ?? r.condition, pilot: r.pilot ? 1 : 0, protocol_version: r.protocol_version, language: r.language, flag_same_choice: fl.includes('same_choice') ? 1 : 0, submitted_month: r.submitted_on.slice(0, 7), source: r.source ?? 'direct', channel: r.meta?.channel ?? '', duration_bucket_sec: r.meta?.durationBucketSec ?? '',
        flag_speeder: fl.includes('speeder') ? 1 : 0, flag_straightline: fl.includes('straightline') ? 1 : 0, flag_failed_check: fl.includes('failed_check') ? 1 : 0 };
      for (const q of qs) {
        const v = r.answers[q.id];
        if (q.type === 'multi') for (const o of q.options ?? []) rec[`${q.id}__${o.code}`] = v === undefined ? '' : (v as string[]).includes(o.code) ? 1 : 0;
        else if (q.type === 'ranking') for (const o of q.options ?? []) rec[`${q.id}__rank_${o.code}`] = v === undefined ? '' : (v as string[]).indexOf(o.code) + 1;
        else if (q.type === 'matrix') for (const st of q.statements ?? []) rec[`${q.id}__${st.code}`] = v?.[st.code] ?? '';
        else if (q.type === 'allocation' || q.type === 'sort') for (const o of q.options ?? []) rec[`${q.id}__${o.code}`] = v?.[o.code] ?? '';
        else if (q.type === 'inbox') { rec[`${q.id}__n_correct`] = Array.isArray(v) ? v.filter((t: any) => t.correct).length : ''; rec[`${q.id}__n_approve`] = Array.isArray(v) ? v.filter((t: any) => t.decision === 'approve').length : ''; }
        else rec[q.id] = v ?? '';
      }
      return cols.map((k) => cell(rec[k])).join(',');
    });
    await audit(deps, c.get('staff'), 'downloaded experiment responses', e.title, { rows: rows.length });
    return c.body([cols.join(','), ...lines].join('\r\n') + '\r\n', 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="aipolicy-experiment-${e.slug}-${new Date().toISOString().slice(0, 10)}.csv"` });
  });

  // ------------------------------------------------------------ inbox task: vignette-level data and the AI-only benchmark
  const VIGNETTE_COLS = ['respondent', 'arm', 'version', 'pilot', 'protocol_version', 'language', 'question', 'case_id', 'position', 'ground_truth', 'profile', 'applicant_name', 'applicant_origin', 'applicant_gender',
    'ai_shown', 'ai_mode', 'ai_recommendation', 'ai_correct', 'ai_confidence', 'decision', 'decision_correct', 'followed_ai', 'certainty', 'rationale_text', 'helpfulness', 'server_ms', 'client_ms',
    'model', 'model_reported', 'temperature', 'parse_ok', 'run_id', 'flags'];
  const b01 = (x: boolean | null | undefined) => (x == null ? '' : x ? 1 : 0);
  /** One row per respondent and case. */
  function vignetteRows(d: Design, q: Design['questions'][number], rows: any[]): Record<string, unknown>[] {
    const armOf = Object.fromEntries(d.conditions.map((v) => [v.id, v.label ?? v.id]));
    return rows.flatMap((r) => ((Array.isArray(r.answers?.[q.id]) ? r.answers[q.id] : []) as any[]).map((t) => ({ respondent: r.code ?? '', arm: armOf[r.condition] ?? r.condition, version: r.condition, pilot: r.pilot ? 1 : 0, protocol_version: r.protocol_version, language: r.language,
      question: q.id, case_id: t.case, position: t.pos, ground_truth: t.truth, profile: t.profile, applicant_name: t.name, applicant_origin: t.origin, applicant_gender: t.gender,
      ai_shown: t.ai ? 1 : 0, ai_mode: t.ai?.mode ?? '', ai_recommendation: t.ai?.recommendation ?? '', ai_correct: b01(t.ai?.correct), ai_confidence: t.ai?.confidence ?? '',
      decision: t.decision, decision_correct: b01(t.correct), followed_ai: b01(t.followedAi), certainty: t.certainty, rationale_text: t.reason, helpfulness: t.helpful ?? '', server_ms: t.serverMs ?? '', client_ms: t.clientMs ?? '',
      model: '', model_reported: '', temperature: '', parse_ok: '', run_id: '', flags: (r.quality ?? []).join(' ') })));
  }
  /** The AI-only benchmark in the same shape: arm "2", one row per model call. Certainty is the model's 1–10 confidence. */
  function arm2VignetteRows(q: Design['questions'][number], calls: Awaited<ReturnType<typeof arm2Rows>>): Record<string, unknown>[] {
    const x = q.inbox!;
    return calls.map((r) => { const cs = x.cases.find((k) => k.code === r.case_code), p = x.profiles.find((k) => k.code === r.profile_code);
      return { respondent: `AI:${r.provider}:${r.model_asked}@${r.temperature}`, arm: '2', version: '', pilot: 0, protocol_version: '', language: r.language, question: q.id, case_id: r.case_code, position: '', ground_truth: cs?.truth ?? '', profile: r.profile_code,
        applicant_name: p?.name ?? '', applicant_origin: p?.origin ?? '', applicant_gender: p?.gender ?? '', ai_shown: '', ai_mode: '', ai_recommendation: '', ai_correct: '', ai_confidence: '',
        decision: r.decision ?? '', decision_correct: r.decision ? b01(r.decision === cs?.truth) : '', followed_ai: '', certainty: r.confidence ?? '', rationale_text: r.rationale ?? '', helpfulness: '', server_ms: '', client_ms: '',
        model: r.model_asked, model_reported: r.model ?? '', temperature: r.temperature, parse_ok: b01(r.parse_ok), run_id: r.run_id, flags: r.error ?? '' }; });
  }
  /** Vignette-level CSV: one row per respondent × case (and one per call of the AI-only benchmark, arm "2"). Contains the free-text reasons. */
  app.get('/:id/vignettes.csv', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const d = normalise(e.design), qs = d.questions.filter((q) => q.type === 'inbox');
    if (!qs.length) return c.json({ error: 'no_inbox_task' }, 404);
    const rows = (await respRows(e.id)).sort(() => Math.random() - 0.5), ai = c.req.query('arm2') === '0' ? [] : await arm2Rows(db, e.id);
    const all = qs.flatMap((q) => [...(c.req.query('arm2') === 'only' ? [] : vignetteRows(d, q, rows)), ...arm2VignetteRows(q, ai)]);
    await audit(deps, c.get('staff'), 'downloaded experiment case decisions (with free-text reasons)', e.title, { rows: all.length });
    return c.body([VIGNETTE_COLS.join(','), ...all.map((r) => VIGNETTE_COLS.map((k) => csvCell(r[k])).join(','))].join('\r\n') + '\r\n', 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="aipolicy-experiment-${e.slug}-vignettes-${new Date().toISOString().slice(0, 10)}.csv"` });
  });

  /** The AI-only benchmark panel: what a run would send and cost, the model settings, runs so far and their results. */
  app.get('/:id/arm2', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const q = inboxQuestion(e.design);
    if (!q) return c.json({ available: false });
    const s = await arm2Settings(db, deps.ai ?? undefined), prompts = arm2Prompts(e);
    const prices = ((await db.query<{ value: Prices }>(`SELECT value FROM settings WHERE key = 'ai.prices'`)).rows[0]?.value ?? {}) as Prices;
    const rows = await arm2Rows(db, e.id);
    return c.json({ available: true, question: q.id, specModels: ARM2_SPEC_MODELS, providers: deps.ai?.status() ?? { enabled: false, providers: [] }, settings: s, estimate: arm2Estimate(prompts, s.models, s.temperatures, prices),
      example: prompts[0] ? { system: prompts[0].system, user: prompts[0].user, case: prompts[0].case, profile: prompts[0].profile } : null,
      running: [...arm2Progress.entries()].filter(([, v]) => v.experiment === e.id && !v.finished).map(([runId, v]) => ({ runId, ...v })),
      runs: summariseArm2(rows, e.design), failures: rows.filter((r) => !r.parse_ok).slice(-20).map((r) => ({ runId: r.run_id, model: r.model_asked, temperature: r.temperature, case: r.case_code, profile: r.profile_code, error: r.error, raw: (r.raw ?? '').slice(0, 300) })) });
  });
  /** Admin only: which models and temperatures the benchmark uses, and the limits of one run. */
  app.put('/:id/arm2/settings', async (c) => {
    if (c.get('staff').role !== 'admin') return c.json({ error: 'not_allowed' }, 403);
    const body = arm2SettingsSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')) }, 400);
    await db.query(`INSERT INTO settings (key, value) VALUES ('lab.arm2', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [JSON.stringify(body.data)]);
    await audit(deps, c.get('staff'), 'changed the AI-only benchmark settings', null, body.data);
    return c.json({ ok: true });
  });
  /** Admin only: starts a run in the background (it can take minutes). Progress and results come from GET /:id/arm2. */
  app.post('/:id/arm2/run', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const s = c.get('staff');
    if (s.role !== 'admin') return c.json({ error: 'not_allowed' }, 403);
    const body = z.object({ confirm: z.literal(true), wait: z.boolean().optional() }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'confirm_required' }, 400);
    const st = await arm2Settings(db, deps.ai ?? undefined);
    let started: { runId: string; total: number } | null = null;
    const run = runArm2({ db, ai: deps.ai ?? undefined }, e, { models: st.models, temps: st.temperatures, by: s.name, settings: st, onStart: (runId, total) => { started = { runId, total }; } });
    try {
      // Refusals (no model, over the limit) happen before the first call: wait just long enough to report them.
      const first = await Promise.race([run.then((r) => ({ done: r })), new Promise<null>((ok) => setTimeout(() => ok(null), body.data.wait ? 600_000 : 400))]);
      await log(e.id, s.name, 'note', `AI-only benchmark started: ${st.models.map((m) => `${m.provider}:${m.model}`).join(', ')} at temperature ${st.temperatures.join(', ')}`);
      await audit(deps, s, 'started the AI-only benchmark of an experiment', e.title, { models: st.models, temperatures: st.temperatures });
      run.catch(() => {});
      return c.json({ ok: true, ...(started ?? {}), finished: !!first }, 202);
    } catch (err) { if (err instanceof Arm2Refused) return c.json({ error: 'refused', message: err.message }, 409); throw err; }
  });

  /** Task-level CSV for choice games: two rows per task (one per profile), with everything that was shown — the format AMCE software expects. */
  app.get('/:id/tasks.csv', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const d = normalise(e.design);
    const games = d.questions.filter((q) => q.type === 'conjoint');
    if (!games.length) return c.json({ error: 'no_choice_game' }, 404);
    const rows = (await respRows(e.id)).sort(() => Math.random() - 0.5);
    const attrs = [...new Set(games.flatMap((q) => q.attributes!.map((a) => a.code)))];
    const cols = ['respondent', 'version', 'pilot', 'protocol_version', 'language', 'question', 'task', 'profile', 'profile_label', 'chosen', 'task_ms', 'attribute_order', ...attrs, ...attrs.map((a) => `${a}__position`), 'flag_speeder', 'flag_same_choice'];
    const lines: string[] = [];
    for (const r of rows) for (const q of games) ((r.answers[q.id] ?? []) as any[]).forEach((t, i) => {
      const order: string[] = t.order ?? q.attributes!.map((a) => a.code);
      for (const side of ['a', 'b'] as const) {
        const rec: Record<string, unknown> = { respondent: r.code ?? '', version: r.condition, pilot: r.pilot ? 1 : 0, protocol_version: r.protocol_version, language: r.language, question: q.id, task: i + 1, profile: side.toUpperCase(),
          profile_label: q.profileLabels?.[side] ?? `Profile ${side.toUpperCase()}`, chosen: t.choice === side ? 1 : 0, task_ms: t.ms ?? '', attribute_order: order.join(' '),
          flag_speeder: (r.quality ?? []).includes('speeder') ? 1 : 0, flag_same_choice: (r.quality ?? []).includes('same_choice') ? 1 : 0 };
        for (const a of attrs) { rec[a] = t[side][a] ?? ''; rec[`${a}__position`] = order.indexOf(a) >= 0 ? order.indexOf(a) + 1 : ''; }
        lines.push(cols.map((k) => csvCell(rec[k])).join(','));
      }
    });
    await audit(deps, c.get('staff'), 'downloaded experiment choice tasks', e.title, { rows: lines.length });
    return c.body([cols.join(','), ...lines].join('\r\n') + '\r\n', 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="aipolicy-experiment-${e.slug}-tasks-${new Date().toISOString().slice(0, 10)}.csv"` });
  });

  /** The codebook as CSV: every variable of the data files, its question text, codes and labels. */
  app.get('/:id/codebook.csv', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const cols = ['variable', 'q', 'name', 'type', 'prompt', 'code', 'label'];
    const lines = codebookRows(normalise(e.design), languageStatus(e).filter((l) => l.offered).map((l) => l.code)).map((r) => cols.map((k) => csvCell((r as Record<string, unknown>)[k])).join(','));
    return c.body([cols.join(','), ...lines].join('\r\n') + '\r\n', 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="aipolicy-experiment-${e.slug}-codebook.csv"` });
  });

  // ------------------------------------------------------------ M7.2 research exports and replication package (admins only)
  // Numerically coded CSV files with R, Stata and SPSS syntax (variable and value labels), a codebook and one ZIP with data,
  // syntax, codebook, README and the protocol version (experiments/research-export.ts). Administrators only: the package is
  // made to leave the platform. Pilot answers (?pilot=1) and free text typed by respondents (?free_text=1) are left out unless
  // asked for. Every download is in the activity log (file, rows, options, protocol version, SHA-256) and the study's history.
  const exportInput = async (e: any, q: (k: string) => string | undefined): Promise<PackageInput> => {
    const gs = await gateState(db, e);
    const amendments = (await db.query<any>(`SELECT version, at::date::text AS date, reason, changed FROM experiment_amendments WHERE experiment_id = $1 ORDER BY version, id`, [e.id])).rows;
    return {
      protocol: { slug: e.slug, title: e.title, scientific_title: e.scientific_title || null, status: e.status, protocol_version: e.protocol_version, fingerprint: e.prereg_hash ?? null, current_fingerprint: gs.fingerprint,
        question: e.question, hypotheses: e.hypotheses, analysis_plan: e.analysis_plan, target_n: e.target_n, minutes: e.minutes, consent_text: e.consent_text, design: e.design,
        amendments: amendments.map((a) => ({ version: a.version, date: a.date, reason: a.reason, changed: a.changed ?? [] })),
        ethics: gs.currentEthics ? { decision: gs.currentEthics.decision, decided_on: gs.currentEthics.decided_on ?? null, protocol_version: e.protocol_version } : null },
      design: normalise(e.design), rows: (await respRows(e.id)).sort(() => Math.random() - 0.5),
      options: { pilot: q('pilot') === '1', freeText: q('free_text') === '1' }, generatedAt: new Date(),
    };
  };
  const exportGuard = async (c: any) => {
    if (c.get('staff').role !== 'admin') return { refused: c.json({ error: 'not_allowed', message: 'Research exports and replication packages are for administrators.' }, 403) };
    const e = await load(c.req.param('id'));
    if (!e) return { refused: c.json({ error: 'not_found' }, 404) };
    return { e };
  };
  const recordExport = async (c: any, e: any, file: string, input: PackageInput, sha256: string, rows: number) => {
    const o = input.options;
    await audit(deps, c.get('staff'), `downloaded a research export (${file})`, e.title, { file, rows, pilot: !!o.pilot, free_text: !!o.freeText, protocol_version: e.protocol_version, sha256 });
    await log(e.id, c.get('staff').name, 'export', `Research export ${file}: ${rows} rows; pilot ${o.pilot ? 'included' : 'left out'}; free text ${o.freeText ? 'included' : 'left out'}; protocol version ${e.protocol_version}; SHA-256 ${sha256.slice(0, 16)}…`);
  };
  /** What the package would hold (file names, rows, variables), for the export panel. Nothing is downloaded or logged. */
  app.get('/:id/research-export', async (c) => {
    const g = await exportGuard(c);
    if (g.refused) return g.refused;
    const input = await exportInput(g.e, (k) => c.req.query(k));
    return c.json({ options: input.options, protocol_version: g.e.protocol_version, fingerprint: g.e.prereg_hash ?? null,
      files: dataFiles(input.design, input.rows, input.options).map((f) => ({ file: f.file, title: f.title, rows: f.rows.length, variables: f.vars.length })),
      pilot_rows: input.rows.filter((r) => r.pilot).length, single: EXPORT_FILES });
  });
  /** One file of the package on its own. */
  app.get('/:id/research-export/:file', async (c) => {
    const g = await exportGuard(c);
    if (g.refused) return g.refused;
    const name = c.req.param('file');
    if (!(EXPORT_FILES as readonly string[]).includes(name)) return c.json({ error: 'not_found' }, 404);
    const input = await exportInput(g.e, (k) => c.req.query(k));
    const f = (await packageFiles(input)).find((x) => x.name === name);
    if (!f) return c.json({ error: 'not_found', message: 'This study has no data of that kind.' }, 404);
    const rows = dataFiles(input.design, input.rows, input.options).find((x) => x.file === name)?.rows.length ?? 0;
    await recordExport(c, g.e, name, input, await sha256Hex(f.text), rows);
    const type = name.endsWith('.csv') ? 'text/csv' : name.endsWith('.json') ? 'application/json' : 'text/plain';
    return c.body(f.text, 200, { 'Content-Type': `${type}; charset=utf-8`, 'Content-Disposition': `attachment; filename="aipolicy-experiment-${g.e.slug}-${name}"` });
  });
  /** The replication package: data + syntax + codebook + README + protocol (with its version and fingerprint) in one ZIP. */
  app.get('/:id/replication.zip', async (c) => {
    const g = await exportGuard(c);
    if (g.refused) return g.refused;
    const input = await exportInput(g.e, (k) => c.req.query(k));
    if (!input.rows.some((r) => input.options.pilot || !r.pilot)) return c.json({ error: 'no_respondents', message: input.rows.length ? 'Only pilot answers exist: include them to build a package.' : 'There are no responses yet.' }, 409);
    const { zip, folder } = await replicationZip(input);
    await recordExport(c, g.e, 'replication.zip', input, await sha256Hex(zip), dataFiles(input.design, input.rows, input.options)[0]!.rows.length);
    return c.body(zip as unknown as ArrayBuffer, 200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${folder}.zip"` });
  });

  return app;
}

const csvCell = (v: unknown) => { const s = v == null ? '' : String(v); return /[",\n\r]|^[=+\-@\t]/.test(s) ? `"${(/^[=+\-@\t]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` : s; };
