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

/** Recruitment links: each gets its own code, so you can see which channel brought respondents. */
const SOURCES: [string, string][] = [['newsletter', 'Weekly Newsletter'], ['app', 'aipolicy app'], ['social', 'Social media'], ['partner', 'Partner organisation'], ['press', 'Press and media'], ['qr', 'Printed QR code']];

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
  thanks_text: z.string().trim().max(1500),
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

const VERB: Record<string, string> = {
  submit: 'sent an experiment for review', return: 'returned an experiment for changes', approve: 'approved an experiment (protocol locked)',
  launch: 'launched an experiment', pause: 'paused an experiment', close: 'closed an experiment',
};

export function experimentsAdmin(deps: Deps) {
  const { db, cfg } = deps;
  const app = new Hono<AdminEnv>();
  const log = (id: string, actor: string, action: string, note?: string | null) =>
    db.query('INSERT INTO experiment_events (experiment_id, actor, action, note) VALUES ($1,$2,$3,$4)', [id, actor, action, note ?? null]);
  const load = async (id: string) => (/^[0-9a-f-]{36}$/i.test(id) ? (await db.query<any>('SELECT * FROM experiments WHERE id = $1', [id])).rows[0] ?? null : null);
  const out = (e: any) => ({
    ...e, created_at: iso(e.created_at), updated_at: iso(e.updated_at), approved_at: iso(e.approved_at), launched_at: iso(e.launched_at), closed_at: iso(e.closed_at), soft_launched_at: iso(e.soft_launched_at), full_launched_at: iso(e.full_launched_at), results_published_at: iso(e.results_published_at),
  });

  app.get('/', async (c) => {
    const { rows } = await db.query<any>(`SELECT e.id, e.slug, e.title, e.status, e.target_n, e.minutes, e.created_by, e.updated_at, e.launched_at, e.closed_at,
        coalesce(e.design->>'format', 'survey') AS format, e.results_public, e.phase, e.protocol_version,
        jsonb_array_length(e.design->'questions') AS questions, jsonb_array_length(e.design->'conditions') AS versions,
        (SELECT count(*)::int FROM experiment_responses r WHERE r.experiment_id = e.id AND NOT r.pilot) AS responses,
        (SELECT count(*)::int FROM experiment_responses r WHERE r.experiment_id = e.id AND r.pilot) AS pilot,
        (SELECT count(*)::int FROM experiment_responses r WHERE r.experiment_id = e.id AND cardinality(r.quality) > 0) AS flagged,
        (SELECT coalesce(sum(n), 0)::int FROM experiment_starts s WHERE s.experiment_id = e.id) AS starts,
        (SELECT count(*)::int FROM experiment_responses r WHERE r.experiment_id = e.id AND r.submitted_on > current_date - 7) AS last7
      FROM experiments e ORDER BY CASE e.status WHEN 'live' THEN 0 WHEN 'review' THEN 1 WHEN 'approved' THEN 2 WHEN 'paused' THEN 3 WHEN 'draft' THEN 4 ELSE 5 END, e.updated_at DESC`);
    return c.json({ items: rows.map(out) });
  });

  app.post('/', async (c) => {
    const body = z.object({ title: z.string().trim().min(3).max(140), template: z.string().max(40).optional(), format: z.enum(['survey', 'experiment', 'conjoint', 'cards', 'poll', 'mixed']).optional() }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: ['title'] }, 400);
    const t = body.data.template ? TEMPLATES.find((x) => x.key === body.data.template) : null;
    if (body.data.template && !t) return c.json({ error: 'invalid', fields: ['template'] }, 400);
    const s = c.get('staff');
    const base = slugify(body.data.title);
    const f = t?.fields;
    const design = f?.design ?? { format: body.data.format ?? 'survey', settings: { profile: false, showResults: true }, conditions: [{ id: 'a', name: 'Version A', intro: '' }], questions: [] };
    for (let i = 0; i < 50; i++) {
      const slug = i ? `${base}-${i + 1}` : base;
      const { rows } = await db.query<{ id: string }>(`INSERT INTO experiments (slug, title, created_by, summary, question, hypotheses, analysis_plan, target_n, minutes, consent_text, thanks_text, design)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb) ON CONFLICT (slug) DO NOTHING RETURNING id`,
        [slug, body.data.title, s.name, f?.summary ?? '', f?.question ?? '', f?.hypotheses ?? '', f?.analysis_plan ?? '', f?.target_n ?? 300, f?.minutes ?? 5, f?.consent_text ?? '', f?.thanks_text ?? '', JSON.stringify(design)]);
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
    return c.json({ ...out(e), missing: missing(e), events: events.map((x) => ({ ...x, at: iso(x.at) })), responsesByVersion: Object.fromEntries(counts.map((r) => [r.condition, r.n])),
      amendments, invitation: invitation && { ...invitation, created_at: iso(invitation.created_at), finished_at: iso(invitation.finished_at) }, inviteAudience: audience, pilotResponses: pilot,
      fingerprintOk: e.prereg_hash ? e.prereg_hash === protocolHash(e) : null });
  });

  app.put('/:id', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    if (e.status !== 'draft') return c.json({ error: 'draft_locked' }, 409);
    const body = editSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')), messages: body.error.issues.slice(0, 5).map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
    const d = { ...body.data } as Record<string, unknown>;
    const cols = Object.keys(d);
    if (!cols.length) return c.json({ ok: true });
    const sets = cols.map((k, i) => `${k} = $${i + 2}${k === 'design' ? '::jsonb' : ''}`);
    await db.query(`UPDATE experiments SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, [e.id, ...cols.map((k) => (k === 'design' ? JSON.stringify(d[k]) : d[k]))]);
    return c.json({ ok: true });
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
  transition('return', ['review'], 'draft', (_e, _s, note) => (note ? null : Response.json({ error: 'reason_required' }, { status: 400 })));
  transition('approve', ['review'], 'approved', async (e, s) => {
    // Four-eyes rule: the person who submitted a study cannot approve it.
    if (e.submitted_by === s.name) return Response.json({ error: 'second_person_required' }, { status: 403 });
    await db.query('UPDATE experiments SET approved_by = $2, approved_at = now(), prereg_hash = $3 WHERE id = $1', [e.id, s.name, protocolHash(e)]);
    return null;
  });
  // ------------------------------------------------------------ launching
  const announceSchema = z.object({ email: z.boolean().default(false), banner: z.boolean().default(false), news: z.boolean().default(false) }).strict();
  const launchSchema = z.object({ mode: z.enum(['soft', 'full']).default('full'), announce: announceSchema.default({ email: false, banner: false, news: false }), note: z.string().trim().max(2000).optional() }).strict();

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
    const body = z.object({ announce: announceSchema.default({ email: false, banner: false, news: false }), pilot: z.enum(['keep', 'discard']).default('keep') }).strict().safeParse((await readJson(c)) ?? {});
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const s = c.get('staff');
    const last = (await db.query<{ amended_by: string }>('SELECT amended_by FROM experiment_amendments WHERE experiment_id = $1 ORDER BY version DESC LIMIT 1', [e.id])).rows[0];
    if (last && last.amended_by === s.name) return c.json({ error: 'second_person_required' }, 403);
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
    if (!['approved', 'live', 'paused'].includes(e.status)) return c.json({ error: 'wrong_status', status: e.status }, 409);
    const body = z.object({ reason: z.string().trim().min(10).max(2000), changes: editSchema }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')), messages: body.error.issues.slice(0, 5).map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
    const ch = body.data.changes as Record<string, unknown>;
    const cols = Object.keys(ch).filter((k) => JSON.stringify(ch[k]) !== JSON.stringify(e[k]));
    if (!cols.length) return c.json({ error: 'no_changes' }, 400);
    // A live study keeps its versions and question ids, so answers before and after the change stay comparable.
    if (ch.design && e.status !== 'approved') {
      const before = normalise(e.design), after = normalise(ch.design);
      const gone = before.conditions.filter((v) => !after.conditions.some((x) => x.id === v.id)).map((v) => v.name);
      const lost = before.questions.filter((q) => !after.questions.some((x) => x.id === q.id && x.type === q.type)).map((q) => q.id);
      if (gone.length || lost.length) return c.json({ error: 'incompatible_change', detail: { versions: gone, questions: lost } }, 409);
    }
    const s = c.get('staff');
    const previous = Object.fromEntries(['title', 'summary', 'question', 'hypotheses', 'analysis_plan', 'target_n', 'minutes', 'consent_text', 'thanks_text', 'design'].map((k) => [k, e[k]]));
    const next = { ...e, ...ch };
    const hash = protocolHash(next);
    const version = e.protocol_version + 1;
    const sets = cols.map((k, i) => `${k} = $${i + 2}${k === 'design' ? '::jsonb' : ''}`);
    await db.query(`UPDATE experiments SET ${sets.join(', ')}, protocol_version = ${version}, prereg_hash = CASE WHEN prereg_hash IS NULL THEN NULL ELSE '${hash}' END, updated_at = now() WHERE id = $1`,
      [e.id, ...cols.map((k) => (k === 'design' ? JSON.stringify(ch[k]) : ch[k]))]);
    await db.query(`INSERT INTO experiment_amendments (experiment_id, version, reason, fingerprint, previous, changed, amended_by) VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7)`,
      [e.id, version, body.data.reason, hash, JSON.stringify(previous), cols, s.name]);
    await log(e.id, s.name, 'amend', `Version ${version}: ${body.data.reason}`);
    await audit(deps, s, 'amended an experiment', e.title, { version, changed: cols });
    return c.json({ ok: true, version, changed: cols });
  });
  transition('pause', ['live'], 'paused');
  transition('close', ['live', 'paused', 'approved'], 'closed', async (e) => { await db.query('UPDATE experiments SET closed_at = now() WHERE id = $1', [e.id]); return null; });

  app.post('/:id/duplicate', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const s = c.get('staff');
    const title = `${e.title} (new version)`.slice(0, 140);
    for (let i = 2; i < 60; i++) {
      const { rows } = await db.query<{ id: string }>(`INSERT INTO experiments (slug, title, summary, question, hypotheses, analysis_plan, target_n, minutes, jurisdictions, consent_text, thanks_text, design, created_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13) ON CONFLICT (slug) DO NOTHING RETURNING id`,
        [`${e.slug.replace(/-v\d+$/, '')}-v${i}`, title, e.summary, e.question, e.hypotheses, e.analysis_plan, e.target_n, e.minutes, e.jurisdictions, e.consent_text, e.thanks_text, JSON.stringify(e.design), s.name]);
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
  const respRows = async (id: string) => (await db.query<any>(`SELECT condition, answers, meta, quality, source, code, pilot, protocol_version, submitted_on::text AS submitted_on
    FROM experiment_responses WHERE experiment_id = $1 ORDER BY id DESC`, [id])).rows;

  /** Results with statistics. ?clean=1 leaves out flagged responses; ?by=p_age (etc.) breaks results down by a profile question. */
  app.get('/:id/results', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const all = await respRows(e.id);
    // Pilot answers are kept apart: shown during the soft launch, left out afterwards unless asked for.
    const pilotWanted = c.req.query('pilot') ? c.req.query('pilot') === '1' : e.phase === 'soft';
    const v = Number(c.req.query('version')) || null;
    const rows = all.filter((r) => (pilotWanted ? true : !r.pilot) && (!v || r.protocol_version === v));
    const by = c.req.query('by');
    const a = analyse(e.design as Design, rows, { clean: c.req.query('clean') === '1', by: by && /^p_[a-z]+$/.test(by) ? by : undefined });
    const versionsUsed = [...new Set(all.map((r) => r.protocol_version))].sort();
    const daily: Record<string, number> = {};
    for (const r of rows) daily[r.submitted_on] = (daily[r.submitted_on] ?? 0) + 1;
    return c.json({ ...a, findings: keyFindings(a), target: e.target_n, format: normalise(e.design).format, profile: normalise(e.design).settings.profile, daily: Object.entries(daily).sort().map(([day, n]) => ({ day, n })),
      pilot: { included: pilotWanted, count: all.filter((r) => r.pilot).length }, protocolVersions: versionsUsed, protocolVersion: v });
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
    const flags = ['speeder', 'straightline', 'failed_check'];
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
        month: r.submitted_on.slice(0, 7), seconds: r.meta?.durationBucketSec ?? null, quality: r.quality ?? [], profile: prof(r) })) });
  });

  app.get('/:id/respondents/:code', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const r = (await db.query<any>(`SELECT condition, answers, meta, quality, source, code, to_char(submitted_on, 'YYYY-MM') AS month FROM experiment_responses WHERE experiment_id = $1 AND code = $2`, [e.id, c.req.param('code')])).rows[0];
    if (!r) return c.json({ error: 'not_found' }, 404);
    const d = normalise(e.design);
    const qs = questionsFor(d, r.condition);
    const detail = (q: any, v: any) => q.type === 'conjoint' ? (v as any[]).map((t) => ({ a: q.attributes.map((at: any) => at.levels.find((l: any) => l.code === t.a[at.code])?.label), b: q.attributes.map((at: any) => at.levels.find((l: any) => l.code === t.b[at.code])?.label), choice: t.choice }))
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
      { header: 'Link', key: 'source', width: 12 }, { header: 'Channel', key: 'channel', width: 10 }, { header: 'Time taken (s, rounded)', key: 'dur', width: 12 }, { header: 'Quality flags', key: 'quality', width: 20 },
      ...qs.map((q) => ({ header: `${q.id}: ${q.prompt}`.slice(0, 120), key: q.id, width: q.type === 'longtext' ? 60 : 30 }))];
    const responses = rows.map((r) => ({ code: r.code ?? '', version: vname[r.condition] ?? r.condition, month: r.submitted_on.slice(0, 7), source: r.source ?? 'direct', channel: r.meta?.channel ?? '',
      dur: r.meta?.durationBucketSec ?? '', quality: (r.quality ?? []).join('; '), ...Object.fromEntries(qs.map((q) => [q.id, display(q, r.answers[q.id])])) }));
    const sheets: { name: string; rows: Record<string, unknown>[]; columns: { header: string; key: string; width?: number }[] }[] = [{ name: 'Respondents', rows: responses, columns: respCols }];
    for (const q of d.questions.filter((q) => q.type === 'maxdiff')) {
      sheets.push({ name: `Best-worst ${q.id}`.slice(0, 31), rows: rows.flatMap((r) => ((r.answers[q.id] ?? []) as any[]).map((t, i) => ({ code: r.code, version: vname[r.condition], set: i + 1, items: t.set.join(' '), best: t.best, worst: t.worst }))),
        columns: [{ header: 'Respondent', key: 'code', width: 11 }, { header: 'Version', key: 'version', width: 20 }, { header: 'Set', key: 'set' }, { header: 'Items shown (codes)', key: 'items', width: 40 }, { header: 'Most (code)', key: 'best', width: 14 }, { header: 'Least (code)', key: 'worst', width: 14 }] });
    }
    for (const q of d.questions.filter((q) => q.type === 'conjoint' || q.type === 'cards')) {
      const long = rows.flatMap((r) => ((r.answers[q.id] ?? []) as any[]).flatMap((t, i) => q.type === 'conjoint'
        ? (['a', 'b'] as const).map((side) => ({ code: r.code, version: vname[r.condition], task: i + 1, profile: side.toUpperCase(), chosen: t.choice === side ? 1 : 0, ...t[side] }))
        : [{ code: r.code, version: vname[r.condition], card: i + 1, answer: t.answer, ms: t.ms ?? '', ...t.levels }]));
      sheets.push({ name: `${q.type === 'conjoint' ? 'Choices' : 'Cards'} ${q.id}`.slice(0, 31), rows: long, columns: [{ header: 'Respondent', key: 'code', width: 11 }, { header: 'Version', key: 'version', width: 20 },
        ...(q.type === 'conjoint' ? [{ header: 'Task', key: 'task' }, { header: 'Profile', key: 'profile' }, { header: 'Chosen (1/0)', key: 'chosen' }] : [{ header: 'Card', key: 'card' }, { header: 'Answer (code)', key: 'answer' }, { header: 'Time (ms)', key: 'ms' }]),
        ...q.attributes!.map((a) => ({ header: `${a.label} (code)`, key: a.code, width: 18 }))] });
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
    const codebook = qs.flatMap((q) => (q.options?.length ? q.options.map((o) => ({ q: q.id, type: q.type, prompt: q.prompt, code: o.code, label: o.label }))
      : q.attributes ? q.attributes.flatMap((at) => at.levels.map((l) => ({ q: q.id, type: q.type, prompt: `${q.prompt} · ${at.label}`, code: `${at.code}=${l.code}`, label: l.label })))
      : q.statements ? q.statements.map((st) => ({ q: q.id, type: q.type, prompt: q.prompt, code: st.code, label: `${st.label} (${q.scale!.min}–${q.scale!.max})` }))
      : [{ q: q.id, type: q.type, prompt: q.prompt, code: q.scale ? `${q.scale.min}–${q.scale.max}` : '', label: q.scale ? `${q.scale.minLabel ?? ''} … ${q.scale.maxLabel ?? ''}` : '' }]));
    const history = (await db.query<any>(`SELECT at::text AS at, actor, action, note FROM experiment_events WHERE experiment_id = $1 ORDER BY at, id`, [e.id])).rows;
    const col = (header: string, key: string, width?: number) => ({ header, key, width });
    sheets.push(
      { name: 'Summary', rows: summary, columns: [col('Question', 'q', 10), col('Question text', 'prompt', 50), col('Version', 'version', 20), col('Answer', 'answer', 34), col('Count / mean', 'n', 14), col('%', 'pct', 8), col('95% CI / note', 'ci', 18), col('Answered', 'answered', 10)] },
      { name: 'Codebook', rows: codebook, columns: [col('Question', 'q', 10), col('Type', 'type', 10), col('Question text', 'prompt', 50), col('Code', 'code', 16), col('Label', 'label', 40)] },
      { name: 'Change log', rows: history, columns: [col('When', 'at', 22), col('Who', 'actor', 18), col('What', 'action', 18), col('Note', 'note', 60)] },
    );
    const file = await workbook(`aipolicy Research: ${e.title}`, [
      `${rows.length} responses of a target of ${e.target_n}. Format: ${d.format}. Versions: ${d.conditions.map((v) => `${v.name} (${rows.filter((r) => r.condition === v.id).length})`).join(', ')}.`,
      'Rows are shuffled and dates are given by month only. Respondent codes are random and cannot be linked to a person.',
      'Quality flags: speeder (under a third of the planned time), straightline (identical answers across a grid, deck or choice game), failed_check (attention check).',
      e.prereg_hash ? `Pre-registered protocol fingerprint (SHA-256): ${e.prereg_hash}` : 'Protocol not yet locked by pre-registration.',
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
    const cols = ['respondent', 'version', 'submitted_month', 'source', 'channel', 'duration_bucket_sec', 'flag_speeder', 'flag_straightline', 'flag_failed_check'];
    for (const q of qs) {
      if (q.type === 'multi') for (const o of q.options ?? []) cols.push(`${q.id}__${o.code}`);
      else if (q.type === 'ranking') for (const o of q.options ?? []) cols.push(`${q.id}__rank_${o.code}`);
      else if (q.type === 'matrix') for (const st of q.statements ?? []) cols.push(`${q.id}__${st.code}`);
      else if (q.type === 'allocation' || q.type === 'sort') for (const o of q.options ?? []) cols.push(`${q.id}__${o.code}`);
      else cols.push(q.id);
    }
    const cell = (v: unknown) => { const s = v == null ? '' : String(v); return /[",\n\r]|^[=+\-@\t]/.test(s) ? `"${(/^[=+\-@\t]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` : s; };
    const lines = rows.map((r) => {
      const fl = r.quality ?? [];
      const rec: Record<string, unknown> = { respondent: r.code ?? '', version: r.condition, submitted_month: r.submitted_on.slice(0, 7), source: r.source ?? 'direct', channel: r.meta?.channel ?? '', duration_bucket_sec: r.meta?.durationBucketSec ?? '',
        flag_speeder: fl.includes('speeder') ? 1 : 0, flag_straightline: fl.includes('straightline') ? 1 : 0, flag_failed_check: fl.includes('failed_check') ? 1 : 0 };
      for (const q of qs) {
        const v = r.answers[q.id];
        if (q.type === 'multi') for (const o of q.options ?? []) rec[`${q.id}__${o.code}`] = v === undefined ? '' : (v as string[]).includes(o.code) ? 1 : 0;
        else if (q.type === 'ranking') for (const o of q.options ?? []) rec[`${q.id}__rank_${o.code}`] = v === undefined ? '' : (v as string[]).indexOf(o.code) + 1;
        else if (q.type === 'matrix') for (const st of q.statements ?? []) rec[`${q.id}__${st.code}`] = v?.[st.code] ?? '';
        else if (q.type === 'allocation' || q.type === 'sort') for (const o of q.options ?? []) rec[`${q.id}__${o.code}`] = v?.[o.code] ?? '';
        else rec[q.id] = v ?? '';
      }
      return cols.map((k) => cell(rec[k])).join(',');
    });
    await audit(deps, c.get('staff'), 'downloaded experiment responses', e.title, { rows: rows.length });
    return c.body([cols.join(','), ...lines].join('\r\n') + '\r\n', 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="aipolicy-experiment-${e.slug}-${new Date().toISOString().slice(0, 10)}.csv"` });
  });

  return app;
}
